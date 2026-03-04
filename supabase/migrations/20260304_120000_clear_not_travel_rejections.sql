-- Clear rejected URLs that were marked as "Not a travel reel"
-- These need to be re-evaluated with the updated classification rules
-- that now accept venue-specific content (food reviews, single-venue reels, etc.)
DELETE FROM rejected_reel_urls WHERE reason = 'Not a travel reel';
