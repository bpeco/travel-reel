import { useState, useEffect } from 'react';
import { useShareIntent } from 'expo-share-intent';
import { isValidReelUrl } from '../utils/url-validation';

interface UseShareHandlerReturn {
  pendingUrl: string | null;
  hasPendingShare: boolean;
  clearPendingShare: () => void;
  shareError: string | null;
}

export function useShareHandler(): UseShareHandlerReturn {
  const { shareIntent, resetShareIntent, error: shareIntentError } = useShareIntent();
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  // Process incoming share intents
  useEffect(() => {
    if (shareIntent?.text && shareIntent.type === 'text') {
      const url = shareIntent.text.trim();

      // Validate the URL
      if (isValidReelUrl(url)) {
        setPendingUrl(url);
        setShareError(null);
      } else {
        setPendingUrl(null);
        setShareError("This URL isn't from TikTok or Instagram");
      }
    } else if (shareIntent?.text === null) {
      // Share intent was cleared
      setPendingUrl(null);
      setShareError(null);
    }
  }, [shareIntent]);

  // Handle errors from expo-share-intent
  useEffect(() => {
    if (shareIntentError) {
      setShareError('Failed to process shared content');
      setPendingUrl(null);
    }
  }, [shareIntentError]);

  const clearPendingShare = () => {
    setPendingUrl(null);
    setShareError(null);
    resetShareIntent();
  };

  return {
    pendingUrl,
    hasPendingShare: pendingUrl !== null,
    clearPendingShare,
    shareError,
  };
}
