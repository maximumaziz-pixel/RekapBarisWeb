'use client';

import { useCallback, useEffect, useState } from 'react';

type InstallChoice = {
  outcome: 'accepted' | 'dismissed';
  platform: string;
};

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

function isAppStandalone() {
  if (typeof window === 'undefined') return false;

  const displayModeStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const navigatorStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

  return displayModeStandalone || navigatorStandalone;
}

export default function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isMobileOrTablet, setIsMobileOrTablet] = useState(false);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const screenQuery = window.matchMedia('(max-width: 1024px)');
    const touchQuery = window.matchMedia('(pointer: coarse)');
    const updateDevice = () => {
      const userAgent = window.navigator.userAgent;
      const ios = /iPhone|iPad|iPod/i.test(userAgent)
        || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
      const mobileOrTabletUA = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
      setIsIOS(ios);
      setIsMobileOrTablet(screenQuery.matches && (touchQuery.matches || mobileOrTabletUA));
    };
    const updateStandalone = () => setIsStandalone(isAppStandalone());
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setIsInstallable(true);
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstallable(false);
      setIsStandalone(true);
    };

    updateStandalone();
    updateDevice();
    displayMode.addEventListener('change', updateStandalone);
    screenQuery.addEventListener('change', updateDevice);
    touchQuery.addEventListener('change', updateDevice);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      displayMode.removeEventListener('change', updateStandalone);
      screenQuery.removeEventListener('change', updateDevice);
      touchQuery.removeEventListener('change', updateDevice);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstall = useCallback(async (): Promise<InstallChoice | null> => {
    if (!deferredPrompt || isStandalone) return null;

    const promptEvent = deferredPrompt;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    setDeferredPrompt(null);
    setIsInstallable(false);
    if (choice.outcome === 'accepted') setIsStandalone(true);

    return choice;
  }, [deferredPrompt, isStandalone]);

  return { isInstallable, isStandalone, isIOS, isMobileOrTablet, handleInstall };
}
