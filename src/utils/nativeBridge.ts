import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function hideSplashScreenSafely(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 250 });
  } catch {
    // Ignore when running outside native shell or already hidden
  }
}

export async function syncStatusBarTheme(theme: 'light' | 'dark'): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    if (theme === 'dark') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#0B1120' });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#FFFFFF' });
    }
  } catch {
    // Ignore on unsupported webviews/devices
  }
}

/**
 * Registers the Android hardware back button handler.
 * If `onNavigateBack()` returns true, the app stays open; otherwise it exits cleanly.
 */
export function registerBackButtonHandler(onNavigateBack: () => boolean): () => void {
  if (!isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let removeFn: (() => void) | null = null;

  CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onNavigateBack();
    if (!handled && !canGoBack) {
      CapApp.exitApp();
    } else if (!handled && canGoBack) {
      window.history.back();
    }
  })
    .then((handle) => {
      if (removed) {
        handle.remove().catch(() => {});
      } else {
        removeFn = () => {
          handle.remove().catch(() => {});
        };
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    removeFn?.();
  };
}

/**
 * Subscribes to online/offline connectivity changes on both Android (Capacitor Network)
 * and standard browsers.
 */
export function subscribeNetworkStatus(onChange: (online: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);

  // Initial state
  onChange(typeof navigator !== 'undefined' ? navigator.onLine : true);

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  let removed = false;
  let capRemove: (() => void) | null = null;

  if (isNativePlatform()) {
    Network.getStatus()
      .then((status) => {
        if (!removed) onChange(status.connected);
      })
      .catch(() => {});

    Network.addListener('networkStatusChange', (status) => {
      if (!removed) onChange(status.connected);
    })
      .then((handle) => {
        if (removed) {
          handle.remove().catch(() => {});
        } else {
          capRemove = () => {
            handle.remove().catch(() => {});
          };
        }
      })
      .catch(() => {});
  }

  return () => {
    removed = true;
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    capRemove?.();
  };
}
