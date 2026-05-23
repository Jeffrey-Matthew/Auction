-- Table definitions for Pitchside Soccer Auction App

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    balance BIGINT DEFAULT 50000000000, -- Default manager budget: $500,000,000.00 (in cents)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Patch any existing users who were created with the old $1M default budget
ALTER TABLE users ALTER COLUMN balance SET DEFAULT 50000000000;
UPDATE users SET balance = 50000000000 WHERE balance = 100000000;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;


CREATE TABLE IF NOT EXISTS auctions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(100) NOT NULL,       -- Player Name
    description TEXT NOT NULL,         -- Biography / Scout report
    starting_bid BIGINT NOT NULL,      -- starting price in cents
    current_bid BIGINT NOT NULL,       -- current highest offer in cents
    image_url TEXT NOT NULL,
    ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    creator_id UUID REFERENCES users(id) ON DELETE SET NULL,
    position VARCHAR(10) NOT NULL DEFAULT 'ST',
    club VARCHAR(50) NOT NULL DEFAULT 'Free Agent',
    rating INT NOT NULL DEFAULT 85,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bids (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_id UUID REFERENCES auctions(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    amount BIGINT NOT NULL, -- in cents
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Seed Data (System Admin/Seller)
INSERT INTO users (id, username, email, password_hash, balance, is_admin)
VALUES 
('d1111111-1111-1111-1111-111111111111', 'TransferBoard', 'board@pitchside.io', '$2a$10$3YmX1z6yW/U8lM3wR.0EoeO1Dxg3.zE2yvHfehTjPWhg7w7w7vK3e', 99999999900, TRUE) -- password123
ON CONFLICT (username) DO UPDATE SET is_admin = TRUE;

-- Seed legendary soccer players on the transfer block
INSERT INTO auctions (id, title, description, starting_bid, current_bid, image_url, ends_at, creator_id, position, club, rating)
VALUES
(
    'a1111111-1111-1111-1111-111111111111',
    'Kylian Mbappé',
    'Unmatched acceleration, clinical finishing, and devastating dribbling on the left wing or down the center. A proven World Cup winner and generational superstar ready to lead any attack. Speed: 97, Dribbling: 92, Shooting: 90.',
    8500000000, -- $85,000,000.00
    8500000000,
    'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&q=80&w=600', -- Soccer action shot
    NOW() + INTERVAL '2 hours',
    'd1111111-1111-1111-1111-111111111111',
    'ST',
    'Real Madrid',
    91
),
(
    'a2222222-2222-2222-2222-222222222222',
    'Erling Haaland',
    'The ultimate physical specimen and goalscoring machine. Combines raw strength, elite positioning, and explosive pace to dominate defensive lines. Premier League Golden Boot holder. Physical: 88, Pace: 89, Shooting: 93.',
    8000000000, -- $80,000,000.00
    8000000000,
    'https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&q=80&w=600',
    NOW() + INTERVAL '5 hours',
    'd1111111-1111-1111-1111-111111111111',
    'ST',
    'Manchester City',
    91
),
(
    'a3333333-3333-3333-3333-333333333333',
    'Jude Bellingham',
    'A complete modern box-to-box midfielder with outstanding maturity, tactical intelligence, and late box-crashing goals. Dominates central corridors. Passing: 83, Dribbling: 87, Defending: 82.',
    7500000000, -- $75,000,000.00
    7500000000,
    'https://images.unsplash.com/photo-1543351611-58f69d7c1781?auto=format&fit=crop&q=80&w=600',
    NOW() + INTERVAL '10 minutes', -- Ending soon for quick bidding tests!
    'd1111111-1111-1111-1111-111111111111',
    'CAM',
    'Real Madrid',
    89
),
(
    'a4444444-4444-4444-4444-444444444444',
    'Bukayo Saka',
    'Arsenal''s star boy and premier right-winger. Known for his elite decision-making, electric 1v1 cuts, and exceptional ball retention. Dribbling: 89, Pace: 87, Passing: 83.',
    6500000000, -- $65,000,000.00
    6500000000,
    'https://images.unsplash.com/photo-1504156806644-815f857993a8?auto=format&fit=crop&q=80&w=600',
    NOW() + INTERVAL '24 hours',
    'd1111111-1111-1111-1111-111111111111',
    'RW',
    'Arsenal',
    87
)
ON CONFLICT (id) DO NOTHING;
