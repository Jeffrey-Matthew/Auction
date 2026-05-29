import React, { useState, useEffect } from 'react';
import { useAuth, API_BASE } from '../context/AuthContext';
import { formatCents } from '../utils/format';
import {
  Trash2, Edit, Plus, ArrowLeft, ShieldAlert, Award, Clock, Activity, Save, X
} from 'lucide-react';
import styles from '../styles/App.module.css';

export default function AdminPanel({ onBackClick }) {
  const { user } = useAuth();
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Form & Modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rating, setRating] = useState(85);
  const [position, setPosition] = useState('ST');
  const [club, setClub] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [startingBidDollars, setStartingBidDollars] = useState('');
  const [currentBidDollars, setCurrentBidDollars] = useState('');
  const [endsAt, setEndsAt] = useState('');

  // Fetch all players
  const fetchPlayers = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_BASE}/api/auctions`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to query transfer board');
      const data = await res.json();
      setPlayers(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlayers();
  }, []);

  // Format Date for datetime-local input
  const formatDateForInput = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    // Adjust to local ISO string format: YYYY-MM-DDTHH:MM
    const pad = (num) => String(num).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  // Open Edit Modal
  const handleOpenEdit = (player) => {
    setSelectedPlayer(player);
    setTitle(player.title);
    setDescription(player.description);
    setRating(player.rating);
    setPosition(player.position);
    setClub(player.club);
    setImageUrl(player.image_url);
    setStartingBidDollars((player.starting_bid / 100).toFixed(2));
    setCurrentBidDollars((player.current_bid / 100).toFixed(2));
    setEndsAt(formatDateForInput(player.ends_at));
    setIsEditModalOpen(true);
  };

  // Open Add Modal
  const handleOpenAdd = () => {
    setTitle('');
    setDescription('');
    setRating(85);
    setPosition('ST');
    setClub('');
    setImageUrl('');
    setStartingBidDollars('10.00');
    setCurrentBidDollars('10.00');
    // Default ends at 2 hours from now
    const twoHoursFromNow = new Date(Date.now() + 2 * 60 * 60 * 1000);
    setEndsAt(formatDateForInput(twoHoursFromNow));
    setIsAddModalOpen(true);
  };

  // Handle Delete Player
  const handleDeletePlayer = async (id, name) => {
    if (!window.confirm(`⚠️ Are you sure you want to delete ${name} from the RPU Auction board?`)) return;

    try {
      const res = await fetch(`${API_BASE}/api/auctions/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove player');
      }
      // Instantly update local list
      setPlayers((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  // Helper to parse date inputs consistently across browsers
  const parseDateInput = (str) => {
    if (!str) return null;
    
    // Check if it's already an ISO or formatted string with timezone info
    if (str.includes('Z') || str.includes('+') || str.match(/T\d{2}:\d{2}:\d{2}/)) {
      const d = new Date(str);
      if (!isNaN(d.getTime())) return d;
    }
    
    // Check if it's datetime-local format: "YYYY-MM-DDTHH:MM"
    const parts = str.split('T');
    if (parts.length === 2) {
      const [datePart, timePart] = parts;
      const dateParts = datePart.split('-');
      const timeParts = timePart.split(':');
      
      if (dateParts.length === 3 && timeParts.length >= 2) {
        const year = parseInt(dateParts[0], 10);
        const month = parseInt(dateParts[1], 10);
        const day = parseInt(dateParts[2], 10);
        const hours = parseInt(timeParts[0], 10);
        const minutes = parseInt(timeParts[1], 10);
        
        if (!isNaN(year) && !isNaN(month) && !isNaN(day) && !isNaN(hours) && !isNaN(minutes)) {
          const d = new Date(year, month - 1, day, hours, minutes);
          if (!isNaN(d.getTime())) return d;
        }
      }
    }
    
    // General fallback
    const fallback = new Date(str);
    return isNaN(fallback.getTime()) ? null : fallback;
  };

  // Handle Save (Create or Update)
  const handleSavePlayer = async (e, type) => {
    e.preventDefault();
    
    try {
      const bidCents = Math.round(parseFloat(startingBidDollars) * 100);
      const currCents = Math.round(parseFloat(currentBidDollars) * 100);

      if (isNaN(bidCents) || bidCents <= 0) {
        throw new Error('Starting valuation must be a positive number');
      }
      
      if (isNaN(currCents) || currCents <= 0) {
        throw new Error('Current bid valuation must be a positive number');
      }

      // Safe date parsing
      const parsedDate = parseDateInput(endsAt);
      if (!parsedDate) {
        throw new Error('Transfer deadline date is invalid or empty. Please enter a valid date and time.');
      }

      const payload = {
        title,
        description,
        rating: parseInt(rating, 10) || 85,
        position,
        club,
        image_url: imageUrl || 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&q=80&w=600',
        starting_bid: bidCents,
        current_bid: currCents,
        ends_at: parsedDate.toISOString(),
      };

      const url = type === 'add' ? `${API_BASE}/api/auctions` : `${API_BASE}/api/auctions/${selectedPlayer.id}`;
      const method = type === 'add' ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Draft listing failed');

      setIsAddModalOpen(false);
      setIsEditModalOpen(false);
      fetchPlayers(); // reload list
    } catch (err) {
      console.error('Failed to save player listing:', err);
      alert(`Error: ${err.message}`);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh', flexDirection: 'column', gap: '1rem' }}>
        <div className="spinner"></div>
        <p style={{ color: 'hsl(var(--text-secondary))' }}>Accessing Admin Console...</p>
      </div>
    );
  }

  return (
    <div className={styles.detailContainer} style={{ maxWidth: '1200px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <button className="btn-secondary" onClick={onBackClick}>
          <ArrowLeft size={16} /> Back to Market
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <h2 style={{ fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, fontSize: '1.5rem' }}>
            <Activity size={22} style={{ color: 'hsl(var(--primary))' }} />
            Draft Board Admin
          </h2>
          <button className="btn-accent" onClick={handleOpenAdd}>
            <Plus size={16} /> Add Player
          </button>
        </div>
      </div>

      {error && (
        <div className="glass-card" style={{ padding: '1.5rem', background: 'hsla(var(--danger-glow))', color: 'hsl(var(--danger))', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.8rem', borderRadius: 'var(--border-radius-md)' }}>
          <ShieldAlert size={20} />
          <span>{error}</span>
        </div>
      )}

      {/* Admin Players Board */}
      <div className="glass-card" style={{ overflowX: 'auto', padding: '1rem', borderRadius: 'var(--border-radius-lg)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '800px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid hsla(var(--border-light))', color: 'hsl(var(--text-secondary))', fontSize: '0.9rem' }}>
              <th style={{ padding: '0.8rem 0.5rem' }}>Player Details</th>
              <th style={{ padding: '0.8rem 0.5rem' }}>Position / OVR</th>
              <th style={{ padding: '0.8rem 0.5rem' }}>Club</th>
              <th style={{ padding: '0.8rem 0.5rem' }}>Starting Bid</th>
              <th style={{ padding: '0.8rem 0.5rem' }}>Current Bid</th>
              <th style={{ padding: '0.8rem 0.5rem' }}>Ends At</th>
              <th style={{ padding: '0.8rem 0.5rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {players.length > 0 ? (
              players.map((player) => (
                <tr key={player.id} style={{ borderBottom: '1px solid hsla(var(--border-light))', fontSize: '0.95rem', transition: 'background-color 0.2s' }}>
                  {/* Photo & Name */}
                  <td style={{ padding: '0.8rem 0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                      <img
                        src={player.image_url}
                        alt={player.title}
                        style={{ width: '45px', height: '45px', borderRadius: 'var(--border-radius-sm)', objectFit: 'cover', border: '1px solid hsla(var(--border-light))' }}
                      />
                      <div>
                        <div style={{ fontWeight: 800, color: 'hsl(var(--text-primary))' }}>{player.title}</div>
                        <div style={{ fontSize: '0.78rem', color: 'hsl(var(--text-muted))', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {player.description}
                        </div>
                      </div>
                    </div>
                  </td>
 
                  {/* Rating / Position */}
                  <td style={{ padding: '0.8rem 0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className={styles.playerBadge} style={{ transform: 'none', position: 'static', padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}>
                        {player.rating} OVR
                      </span>
                      <span style={{ fontWeight: 800, color: 'hsl(var(--primary))' }}>{player.position}</span>
                    </div>
                  </td>
 
                  {/* Club */}
                  <td style={{ padding: '0.8rem 0.5rem', fontWeight: 600 }}>{player.club}</td>
 
                  {/* Starting price */}
                  <td style={{ padding: '0.8rem 0.5rem', color: 'hsl(var(--text-secondary))' }}>{formatCents(player.starting_bid)}</td>
 
                  {/* Current highest offer */}
                  <td style={{ padding: '0.8rem 0.5rem', fontWeight: 800, color: 'hsl(var(--accent))' }}>{formatCents(player.current_bid)}</td>
 
                  {/* Timer ends */}
                  <td style={{ padding: '0.8rem 0.5rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Clock size={13} style={{ color: 'hsl(var(--text-muted))' }} />
                      <span>{new Date(player.ends_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </div>
                  </td>
 
                  {/* Admin controls */}
                  <td style={{ padding: '0.8rem 0.5rem', textAlign: 'right' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                      <button
                        onClick={() => handleOpenEdit(player)}
                        className="btn-secondary"
                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', gap: '0.3rem', border: '1px solid hsla(var(--primary), 0.2)', color: 'hsl(var(--primary))' }}
                      >
                        <Edit size={13} /> Edit
                      </button>
                      <button
                        onClick={() => handleDeletePlayer(player.id, player.title)}
                        className="btn-secondary"
                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', gap: '0.3rem', border: '1px solid hsla(var(--danger), 0.2)', color: 'hsl(var(--danger))' }}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'hsl(var(--text-muted))' }}>
                  No draft player entries listed on the board yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Player Modal */}
      {(isAddModalOpen || isEditModalOpen) && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'hsla(var(--text-primary), 0.15)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 3000, padding: '1rem' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '600px', padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', overflowY: 'auto', maxHeight: '90vh', background: 'hsl(var(--bg-glass))', border: '1px solid hsla(var(--border-light))', color: 'hsl(var(--text-primary))', boxShadow: '0 20px 50px rgba(0, 0, 0, 0.08)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid hsla(var(--border-light))', paddingBottom: '0.8rem' }}>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Award size={20} style={{ color: 'hsl(var(--accent))' }} />
                {isAddModalOpen ? 'Draft New Player' : `Edit Listing: ${selectedPlayer?.title}`}
              </h3>
              <button
                onClick={() => { setIsAddModalOpen(false); setIsEditModalOpen(false); }}
                style={{ background: 'none', border: 'none', color: 'hsl(var(--text-muted))', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={(e) => handleSavePlayer(e, isAddModalOpen ? 'add' : 'edit')} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                {/* Title (Player Name) */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Player Name</label>
                  <input
                    type="text"
                    className={styles.bidInput}
                    style={{ width: '100%', padding: '0.6rem 1rem' }}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                {/* Rating / OVR */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>OVR Rating</label>
                  <input
                    type="number"
                    min="50"
                    max="99"
                    className={styles.bidInput}
                    style={{ width: '100%', padding: '0.6rem 1rem' }}
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                {/* Position */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Position</label>
                  <select
                    className={styles.bidInput}
                    style={{ width: '100%', padding: '0.6rem 1rem', background: 'hsl(var(--bg-glass))', color: 'hsl(var(--text-primary))' }}
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    required
                  >
                    <option value="ST">ST (Striker)</option>
                    <option value="CF">CF (Center Forward)</option>
                    <option value="LW">LW (Left Wing)</option>
                    <option value="RW">RW (Right Wing)</option>
                    <option value="CAM">CAM (Attacking Mid)</option>
                    <option value="CM">CM (Central Mid)</option>
                    <option value="CDM">CDM (Defensive Mid)</option>
                    <option value="CB">CB (Center Back)</option>
                    <option value="LB">LB (Left Back)</option>
                    <option value="RB">RB (Right Back)</option>
                    <option value="GK">GK (Goalkeeper)</option>
                  </select>
                </div>

                {/* Club */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Club</label>
                  <input
                    type="text"
                    className={styles.bidInput}
                    style={{ width: '100%', padding: '0.6rem 1rem' }}
                    value={club}
                    onChange={(e) => setClub(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Bio & Scout Report</label>
                <textarea
                  className={styles.bidInput}
                  style={{ width: '100%', padding: '0.6rem 1rem', minHeight: '80px', fontFamily: 'inherit', resize: 'vertical' }}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              {/* Image URL */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Photo Image URL</label>
                <input
                  type="url"
                  className={styles.bidInput}
                  style={{ width: '100%', padding: '0.6rem 1rem' }}
                  placeholder="Leave blank for generic default photo"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                {/* Starting Price */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Starting Bid ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    className={styles.bidInput}
                    style={{ width: '100%', padding: '0.6rem 1rem' }}
                    value={startingBidDollars}
                    onChange={(e) => setStartingBidDollars(e.target.value)}
                    required
                  />
                </div>

                {/* Current Price (Only for edit) */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Current High Bid ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    className={styles.bidInput}
                    style={{ width: '100%', padding: '0.6rem 1rem' }}
                    value={currentBidDollars}
                    onChange={(e) => setCurrentBidDollars(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Ends At (Datetime Local) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem', color: 'hsl(var(--text-secondary))' }}>Transfer Deadline</label>
                <input
                  type="datetime-local"
                  className={styles.bidInput}
                  style={{ width: '100%', padding: '0.6rem 1rem' }}
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  required
                />
              </div>

              {/* Save Controls */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.8rem', marginTop: '1rem', borderTop: '1px solid hsla(var(--border-light))', paddingTop: '1rem' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => { setIsAddModalOpen(false); setIsEditModalOpen(false); }}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary" style={{ gap: '0.4rem' }}>
                  <Save size={16} /> Save Player
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
