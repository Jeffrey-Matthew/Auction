import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth, API_BASE } from './context/AuthContext';
import Navbar from './components/Navbar';
import AuctionCard from './components/AuctionCard';
import AuctionDetail from './components/AuctionDetail';
import AuthModal from './components/AuthModal';
import NewAuctionModal from './components/NewAuctionModal';
import AdminPanel from './components/AdminPanel';
import { useWebSocket } from './hooks/useWebSocket';
import styles from './styles/App.module.css';
import { Gavel, RefreshCw } from 'lucide-react';

function AppContent() {
  const { user } = useAuth();
  const [auctions, setAuctions] = useState([]);
  const [selectedAuctionId, setSelectedAuctionId] = useState(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isNewAuctionOpen, setIsNewAuctionOpen] = useState(false);
  const [isAdminViewActive, setIsAdminViewActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // On mount, read ?auction=<id> from the URL to support shared links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const auctionId = params.get('auction');
    if (auctionId) {
      setSelectedAuctionId(auctionId);
    }
  }, []);

  const fetchAuctions = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_BASE}/api/auctions`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to query active transfer market.');
      const data = await res.json();
      setAuctions(data);
    } catch (err) {
      console.error(err);
      setError('Failed to connect to the transfer market.');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuctionsSilently = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auctions`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setAuctions(data);
      }
    } catch (err) {
      console.error('Lobby sync failed:', err);
    }
  };

  useEffect(() => {
    fetchAuctions();
  }, []);

  // Connect to general lobby WebSocket to hear about creates, edits, deletes, and bids live!
  const handleLobbyWsMessage = useCallback((message) => {
    if (message.type === 'NEW_BID') {
      setAuctions((prev) =>
        prev.map((auc) =>
          auc.id === message.auction_id
            ? { ...auc, current_bid: message.current_bid }
            : auc
        )
      );
    }

    if (message.type === 'AUCTION_CREATED') {
      setAuctions((prev) => {
        // Prevent duplicate entries
        if (prev.some((auc) => auc.id === message.auction.id)) return prev;
        return [message.auction, ...prev];
      });
    }

    if (message.type === 'AUCTION_UPDATED') {
      // Let's re-fetch silently to get the full profile updates (title, OVR, club, etc.)!
      fetchAuctionsSilently();
    }

    if (message.type === 'AUCTION_DELETED') {
      setAuctions((prev) => prev.filter((auc) => auc.id !== message.auction_id));
      if (selectedAuctionId === message.auction_id) {
        setSelectedAuctionId(null);
        alert('⚠️ This player listing has been closed or removed by the administrator.');
      }
    }
  }, [selectedAuctionId]);

  useWebSocket('lobby', handleLobbyWsMessage);

  // Navigate to an auction: update URL and local state
  const openAuction = (id) => {
    setIsAdminViewActive(false);
    setSelectedAuctionId(id);
    const url = new URL(window.location.href);
    url.searchParams.set('auction', id);
    window.history.pushState({}, '', url.toString());
  };

  // Go back to grid: clear URL param and local state
  const closeAuction = () => {
    setSelectedAuctionId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('auction');
    window.history.pushState({}, '', url.toString());
  };

  // Handle browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const id = params.get('auction');
      setSelectedAuctionId(id || null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleAuctionCreated = (newAuction) => {
    setAuctions((prev) => [newAuction, ...prev]);
  };

  return (
    <div>
      <Navbar
        onLogoClick={() => { setIsAdminViewActive(false); closeAuction(); }}
        onAddListingClick={() => setIsNewAuctionOpen(true)}
        onAuthClick={() => setIsAuthModalOpen(true)}
        onAdminClick={() => { setSelectedAuctionId(null); setIsAdminViewActive(!isAdminViewActive); }}
        isAdminViewActive={isAdminViewActive}
      />

      {isAdminViewActive && user && user.is_admin ? (
        <AdminPanel onBackClick={() => setIsAdminViewActive(false)} />
      ) : selectedAuctionId ? (
        <AuctionDetail
          auctionId={selectedAuctionId}
          onBackClick={closeAuction}
          onAuthClick={() => setIsAuthModalOpen(true)}
        />
      ) : (
        <div>
          {/* Hero Banner */}
          <div className={styles.heroContainer}>
            <h1 className={`${styles.heroTitle} text-gradient-purple`}>
              RPU Auction
            </h1>
            <p className={styles.heroSubtitle}>
              Scout premium players, coordinate bidding wars, and build your dream team with friends in real-time.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
              <button
                className="btn-primary"
                onClick={fetchAuctions}
                style={{ gap: '0.4rem', fontSize: '0.9rem', padding: '0.6rem 1.2rem' }}
              >
                <RefreshCw size={15} /> Refresh Market
              </button>
            </div>
          </div>

          {/* Auction Grid */}
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '30vh', flexDirection: 'column', gap: '1rem' }}>
              <div className="spinner"></div>
              <p style={{ color: 'hsl(var(--text-secondary))' }}>Loading Transfer Market...</p>
            </div>
          ) : error ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(var(--danger))' }}>
              {error}
            </div>
          ) : auctions.length === 0 ? (
            <div
              className="glass-card"
              style={{ maxWidth: '500px', margin: '2rem auto', padding: '3rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}
            >
              <Gavel size={40} style={{ color: 'hsl(var(--text-muted))' }} />
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800 }}>No Active Listings</h3>
              <p style={{ color: 'hsl(var(--text-secondary))', fontSize: '0.9rem' }}>
                No players are on the transfer block right now.
              </p>
              {user && (
                <button className="btn-accent" onClick={() => setIsNewAuctionOpen(true)}>
                  List First Player
                </button>
              )}
            </div>
          ) : (
            <div className={styles.gridContainer}>
              {auctions.map((auction) => (
                <AuctionCard
                  key={auction.id}
                  auction={auction}
                  onClick={openAuction}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
      <NewAuctionModal
        isOpen={isNewAuctionOpen}
        onClose={() => setIsNewAuctionOpen(false)}
        onAuctionCreated={handleAuctionCreated}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
