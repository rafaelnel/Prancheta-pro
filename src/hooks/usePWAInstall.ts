import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __pwaDeferredPrompt?: BeforeInstallPromptEvent | null;
    __pwaInstalled?: boolean;
  }
}

// Store deferred prompt at module level so navigating between CareerHubScreen
// and the main App never loses a previously fired beforeinstallprompt event.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;

function getInitialDeferredPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window !== 'undefined' && window.__pwaDeferredPrompt) {
    cachedDeferredPrompt = window.__pwaDeferredPrompt;
  }
  return cachedDeferredPrompt;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.__pwaInstalled === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => getInitialDeferredPrompt());
  const [isInstalled, setIsInstalled] = useState<boolean>(() =>
    detectStandalone()
  );
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    setIsInstalled(detectStandalone());

    const existingPrompt = getInitialDeferredPrompt();
    if (existingPrompt) {
      setDeferredPrompt(existingPrompt);
    }

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      cachedDeferredPrompt = promptEvent;
      window.__pwaDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleEarlyCapturedPrompt = () => {
      const captured = window.__pwaDeferredPrompt ?? cachedDeferredPrompt;
      if (captured) {
        cachedDeferredPrompt = captured;
        setDeferredPrompt(captured);
      }
    };

    const handleAppInstalled = () => {
      cachedDeferredPrompt = null;
      window.__pwaDeferredPrompt = null;
      window.__pwaInstalled = true;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const standaloneMedia = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        handleAppInstalled();
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('pwa:beforeinstallprompt', handleEarlyCapturedPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('pwa:appinstalled', handleAppInstalled);
    standaloneMedia.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener(
        'pwa:beforeinstallprompt',
        handleEarlyCapturedPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa:appinstalled', handleAppInstalled);
      standaloneMedia.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = async () => {
    const activePrompt =
      deferredPrompt ||
      cachedDeferredPrompt ||
      (typeof window !== 'undefined' ? window.__pwaDeferredPrompt : null);
    if (!activePrompt) return false;

    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      // Chromium only allows calling prompt() once per BeforeInstallPromptEvent
      cachedDeferredPrompt = null;
      if (typeof window !== 'undefined') {
        window.__pwaDeferredPrompt = null;
      }
      setDeferredPrompt(null);

      if (outcome === 'accepted') {
        if (typeof window !== 'undefined') {
          window.__pwaInstalled = true;
        }
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      cachedDeferredPrompt = null;
      if (typeof window !== 'undefined') {
        window.__pwaDeferredPrompt = null;
      }
      setDeferredPrompt(null);
      return false;
    }
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
