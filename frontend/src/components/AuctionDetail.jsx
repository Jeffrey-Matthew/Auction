import React, { useState, useEffect, useCallback } from 'react';
import { useAuth, API_BASE } from '../context/AuthContext';
import { useWebSocket } from '../hooks/useWebSocket';
import Toast from './Toast';
import styles from '../styles/App.module.css';
import { formatCents } from '../utils/format';
import {
  ArrowLeft, Clock, ShieldAlert, Award, Zap, Users, Link, Check,
} from 'lucide-react';

// Web Audio API Synthesizer for a high-fidelity modern draft room chime
const playChime = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    
    const playTone = (freq, startTime, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      
      gain.gain.setValueAtTime(0.08, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    };
    
    const now = ctx.currentTime;
    playTone(523.25, now, 0.35);       // C5
    playTone(659.25, now + 0.07, 0.35); // E5
    playTone(783.99, now + 0.14, 0.5);  // G5
  } catch (e) {
    console.error('Audio chime failed to play:', e);
  }
};

export default function AuctionDetail({ auctionId, onBackClick, onAuthClick }) {
  const { user, updateUserBalance } = useAuth();
  const [auction, setAuction] = useState(null);
  const [bids, setBids] = useState([]);
  const [bidAmountDollars, setBidAmountDollars] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [timeLeft, setTimeLeft] = useState('');
  const [isEndingSoon, setIsEndingSoon] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [animateBid, setAnimateBid] = useState(false);

  // Keep a ref of latest bids so the WS handler never has a stale closure
  // without needing bids as a dependency (which would re-register the socket)
  const bidsRef = React.useRef(bids);
  useEffect(() => { bidsRef.current = bids; }, [bids]);

  // Presence counter
  const [managersOnline, setManagersOnline] = useState(0);

  // Toast state
  const [toast, setToast] = useState(null); // { message, variant }

  // Copy link state
  const [copied, setCopied] = useState(false);

  // Fetch initial details
  const fetchDetails = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE}/api/auctions/${auctionId}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setAuction(data);
        setBids(data.bids || []);
      } else {
        setError('Failed to load player details.');
      }
    } catch (err) {
      setError('Connection failure.');
    } finally {
      setLoading(false);
    }
  }, [auctionId]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  // WebSocket message handler
  const handleWsMessage = useCallback((message) => {
    if (message.auction_id !== auctionId) return;

    if (message.type === 'NEW_BID') {
      const prevTopBid = bidsRef.current[0];
      const newBids = message.bids || [];
      const newTopBid = newBids[0];

      setAuction((prev) => prev ? { ...prev, current_bid: message.current_bid } : null);
      setBids(newBids);
      setAnimateBid(true);
      setTimeout(() => setAnimateBid(false), 800);

      // Play real-time browser audio chime to alert all managers
      playChime();

      // Notify all users in the room
      if (newTopBid) {
        if (user && newTopBid.username === user.username) {
          setToast({
            message: `✅ Your transfer offer of ${formatCents(newTopBid.amount)} has been registered!`,
            variant: 'success',
          });
        } else {
          setToast({
            message: `⚽ New Offer! @${newTopBid.username} bid ${formatCents(newTopBid.amount)} for this player.`,
            variant: 'bid',
          });
        }
      }

      // Outbid detection: previous top was ours, now it isn't
      if (
        user &&
        prevTopBid &&
        prevTopBid.username === user.username &&
        newTopBid &&
        newTopBid.username !== user.username
      ) {
        setTimeout(() => {
          setToast({
            message: `⚡ You've been outbid by @${newTopBid.username}! Your budget has been refunded.`,
            variant: 'outbid',
          });
        }, 1200); // Slight delay so the outbid alert follows the initial bid announcement smoothly
      }
    }

    if (message.type === 'PRESENCE') {
      setManagersOnline(message.count || 0);
    }
  }, [auctionId, user]);

  useWebSocket(auctionId, handleWsMessage);

  // Countdown timer
  useEffect(() => {
    if (!auction) return;
    const endsAt = new Date(auction.ends_at).getTime();
    const tick = () => {
      const diff = endsAt - Date.now();
      if (diff <= 0) {
        setTimeLeft('Window Closed');
        setHasEnded(true);
        setIsEndingSoon(false);
        return;
      }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setIsEndingSoon(diff < 5 * 60000);
      setTimeLeft(`${h > 0 ? h + 'h ' : ''}${m > 0 || h > 0 ? m + 'm ' : ''}${s}s`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [auction]);

  // Bid submission
  const handlePlaceBid = async (e) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSuccess(false);
    setSubmitting(true);

    const bidCents = Math.round(parseFloat(bidAmountDollars) * 100);
    if (isNaN(bidCents) || bidCents <= 0) {
      setError('Please enter a valid bid amount.');
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/auctions/${auctionId}/bid`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: bidCents }),
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transfer offer rejected');

      setSuccess(true);
      updateUserBalance(data.user_balance);
      setBidAmountDollars('');
      setTimeout(() => setSuccess(false), 4000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Copy shareable link
  const handleCopyLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh', flexDirection: 'column', gap: '1rem' }}>
        <div className="spinner"></div>
        <p style={{ color: 'hsl(var(--text-secondary))' }}>Accessing Player Profile...</p>
      </div>
    );
  }

  if (!auction) {
    return (
      <div className={styles.detailContainer}>
        <button className="btn-secondary" onClick={onBackClick}><ArrowLeft size={16} /> Back</button>
        <p style={{ textAlign: 'center', marginTop: '3rem', color: 'hsl(var(--danger))' }}>
          {error || 'Player not found.'}
        </p>
      </div>
    );
  }

  const minBid = bids.length === 0
    ? auction.starting_bid
    : auction.current_bid + 10000000;

  const isUserSeller = user && user.id === auction.creator_id;

  return (
    <>
      {/* Outbid / other toast notifications */}
      {toast && (
        <Toast
          message={toast.message}
          variant={toast.variant}
          onDismiss={() => setToast(null)}
        />
      )}

      <div className={styles.detailContainer}>
        {/* Top bar: back + presence + copy link */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.8rem' }}>
          <button className="btn-secondary" onClick={onBackClick}>
            <ArrowLeft size={16} /> Transfer Market
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {/* Live managers online badge */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.4rem 1rem',
                background: managersOnline > 0 ? 'hsla(var(--primary-glow))' : 'hsla(var(--text-primary), 0.04)',
                border: `1px solid ${managersOnline > 0 ? 'hsla(var(--primary), 0.25)' : 'hsla(var(--border-light))'}`,
                borderRadius: '30px',
                fontSize: '0.85rem',
                fontWeight: 700,
                fontFamily: 'var(--font-heading)',
                color: managersOnline > 0 ? 'hsl(var(--primary-hover))' : 'hsl(var(--text-muted))',
              }}
            >
              {/* Pulsing dot */}
              <span
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: managersOnline > 0 ? 'hsl(var(--primary))' : 'hsl(var(--text-muted))',
                  animation: managersOnline > 0 ? 'pulse-ring 1.5s infinite' : 'none',
                  flexShrink: 0,
                }}
              />
              <Users size={14} />
              {managersOnline} Manager{managersOnline !== 1 ? 's' : ''} Online
            </div>

            {/* Copy shareable link button */}
            <button
              onClick={handleCopyLink}
              className="btn-secondary"
              style={{
                padding: '0.4rem 1rem',
                fontSize: '0.85rem',
                gap: '0.4rem',
                ...(copied ? { borderColor: 'hsla(var(--primary), 0.4)', color: 'hsl(var(--primary-hover))' } : {}),
              }}
            >
              {copied ? <><Check size={14} /> Copied!</> : <><Link size={14} /> Copy Link</>}
            </button>
          </div>
        </div>

        <div className={styles.detailGrid}>
          {/* Left: Image + Bid History */}
          <div>
            <div className={styles.detailImageContainer} style={{ position: 'relative' }}>
              {/* OVR Badge */}
              <div
                className={styles.playerBadge}
                style={{ transform: 'scale(1.2)', top: '20px', left: '20px', padding: '0.45rem 1rem', fontSize: '1rem', boxShadow: '0 0 20px hsla(var(--accent), 0.5)' }}
              >
                <span>{auction.rating} OVR</span>
                <span style={{ opacity: 0.6 }}>|</span>
                <span style={{ color: 'hsl(var(--bg-deep))', fontWeight: 900 }}>{auction.position}</span>
              </div>
              <img src={auction.image_url} alt={auction.title} className={styles.detailImage} />
            </div>

            {/* Live Bid Feed */}
            <div className={`${styles.historyPanel} glass-card`} style={{ marginTop: '2rem' }}>
              <h3 className={styles.historyTitle}>
                <div className={styles.pulseDot} />
                Live Transfer Offers
              </h3>
              <div className={styles.bidsList}>
                {bids.length > 0 ? (
                  bids.map((b, i) => (
                    <div key={b.id || i} className={styles.bidItem}>
                      <div className={styles.bidUser}>
                        <span className={styles.bidderName}>
                          @{b.username || 'Anonymous'}
                          {user && b.username === user.username && (
                            <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', color: 'hsl(var(--primary-hover))', fontWeight: 700 }}>
                              (You)
                            </span>
                          )}
                        </span>
                        <span className={styles.bidTime}>
                          {new Date(b.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </span>
                      </div>
                      <span className={i === 0 ? styles.bidAmtFirst : styles.bidAmt}>
                        {formatCents(b.amount)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className={styles.emptyBids}>No offers yet. Be the first manager to bid!</div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Info + Bidding */}
          <div>
            <div className={`${styles.detailCard} glass-card`}>
              <div className={styles.detailHeader}>
                <h1 className={styles.detailTitle}>{auction.title}</h1>
              </div>

              <p className={styles.creatorTag}>
                Listed by: <span className={styles.creatorVal}>@{auction.creator_username}</span>
              </p>

              {/* Player Stats */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div className={styles.playerClub} style={{ fontSize: '1rem', marginBottom: '0.6rem' }}>
                  Club: <span style={{ color: '#fff' }}>{auction.club}</span>
                </div>
                <div className={styles.playerStatsGrid}>
                  <div className={styles.playerStatBox}>
                    <div className={styles.playerStatLabel}>Position</div>
                    <div className={styles.playerStatVal}>{auction.position}</div>
                  </div>
                  <div className={styles.playerStatBox}>
                    <div className={styles.playerStatLabel}>OVR</div>
                    <div className={styles.playerStatVal} style={{ color: 'hsl(var(--accent))' }}>{auction.rating}</div>
                  </div>
                  <div className={styles.playerStatBox}>
                    <div className={styles.playerStatLabel}>Chemistry</div>
                    <div className={styles.playerStatVal}>100%</div>
                  </div>
                </div>
              </div>

              <p className={styles.detailDesc}>{auction.description}</p>

              {/* Timer + Current Valuation */}
              <div className={styles.detailTimerRow}>
                <div>
                  <div className={styles.timerLabel}>Transfer Window</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
                    <Clock size={18} style={{ color: isEndingSoon ? 'hsl(var(--danger))' : 'hsl(var(--primary))' }} />
                    <span className={isEndingSoon ? styles.timerValActive : styles.timerVal}>{timeLeft}</span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className={styles.timerLabel}>Current Valuation</div>
                  <div
                    className={animateBid ? 'animate-bid' : ''}
                    style={{ fontFamily: 'var(--font-heading)', fontSize: '1.8rem', fontWeight: 900, color: 'hsl(var(--accent))' }}
                  >
                    {formatCents(auction.current_bid)}
                  </div>
                </div>
              </div>

              {/* Bidding Area */}
              {hasEnded ? (
                <div className="glass-card" style={{ padding: '2rem', textAlign: 'center', borderRadius: 'var(--border-radius-md)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                  <Award size={36} style={{ color: 'hsl(var(--accent))' }} />
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Transfer Window Closed</h3>
                  <p style={{ color: 'hsl(var(--text-secondary))', fontSize: '0.9rem' }}>
                    {bids.length > 0
                      ? `Winning offer: ${formatCents(auction.current_bid)} by @${bids[0].username}`
                      : 'No offers were placed.'}
                  </p>
                </div>
              ) : !user ? (
                <div className="glass-card" style={{ background: 'hsla(var(--primary-glow))', padding: '2rem', textAlign: 'center', borderRadius: 'var(--border-radius-md)', border: '1px solid hsla(var(--primary), 0.2)' }}>
                  <Users size={24} style={{ color: 'hsl(var(--primary-hover))', marginBottom: '0.6rem' }} />
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.4rem' }}>Transfer Lock</h3>
                  <p style={{ color: 'hsl(var(--text-secondary))', fontSize: '0.88rem', marginBottom: '1.2rem' }}>
                    Sign in to submit transfer offers. Share this link with other managers to start a bidding war!
                  </p>
                  <button className="btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={onAuthClick}>
                    Join Draft Room
                  </button>
                </div>
              ) : isUserSeller ? (
                <div className="glass-card" style={{ background: 'hsla(var(--danger-glow))', padding: '2rem', borderRadius: 'var(--border-radius-md)', border: '1px solid hsla(var(--danger), 0.2)', display: 'flex', alignItems: 'flex-start', gap: '0.8rem' }}>
                  <ShieldAlert size={24} style={{ color: 'hsl(var(--danger))', flexShrink: 0 }} />
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.2rem', color: 'hsl(var(--danger))' }}>Owner Mode</h3>
                    <p style={{ color: 'hsl(var(--text-secondary))', fontSize: '0.88rem' }}>
                      You listed this player. Share the link above with other managers to invite them to bid!
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handlePlaceBid} className={styles.bidForm}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600 }}>
                    <span style={{ color: 'hsl(var(--text-secondary))' }}>Submit Transfer Offer</span>
                    <span style={{ color: 'hsl(var(--accent))' }}>Min: {formatCents(minBid)}</span>
                  </div>

                  <div className={styles.bidInputWrapper}>
                    <div style={{ position: 'relative', flexGrow: 1 }}>
                      <span style={{ position: 'absolute', left: '16px', top: '12px', color: 'hsl(var(--text-muted))', fontWeight: 700, fontSize: '1.2rem' }}>$</span>
                      <input
                        type="number"
                        step="100000"
                        min={(minBid / 100).toFixed(2)}
                        className={styles.bidInput}
                        placeholder={(minBid / 100).toFixed(2)}
                        value={bidAmountDollars}
                        onChange={(e) => setBidAmountDollars(e.target.value)}
                        style={{ paddingLeft: '2.5rem' }}
                        required
                      />
                    </div>
                    <button type="submit" className="btn-accent" disabled={submitting}>
                      {submitting
                        ? <div className="spinner" style={{ width: '20px', height: '20px' }}></div>
                        : 'Submit Offer'}
                    </button>
                  </div>

                  {error && (
                    <div className={styles.errorText} style={{ marginBottom: 0 }}>
                      <ShieldAlert size={16} /> <span>{error}</span>
                    </div>
                  )}
                  {success && (
                    <div className={styles.successAlert}>
                      <Zap size={16} /> <span>Offer registered on the transfer ledger!</span>
                    </div>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
