import { useEffect, useState } from 'react';
import { CheckCircle2, Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
    );
  });
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (isInstalled) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 h-9 text-[11px] font-mono uppercase tracking-[0.06em] text-kb-success-text whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        <span className={compact ? 'hidden xl:inline' : ''}>Installed</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="h-9 inline-flex items-center gap-1.5 px-3 rounded-sm border border-kb-border bg-kb-surface text-xs font-semibold text-kb-text hover:bg-kb-elevated transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-kb-accent" aria-hidden="true" />
        <span className={compact ? 'hidden xl:inline' : ''}>Install App</span>
      </button>

      {showGuide ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install Krikbuzz Live"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--kb-backdrop)' }}
        >
          <div className="w-full max-w-md rounded-sm border border-kb-border bg-kb-surface p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-kb-text">Install Krikbuzz Live</h2>
              <button
                type="button"
                aria-label="Close installation instructions"
                onClick={() => setShowGuide(false)}
                className="text-kb-muted hover:text-kb-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-kb-body leading-relaxed">
              Your browser did not expose an automatic install prompt. You can install Krikbuzz Live manually:
            </p>
            <ul className="text-xs text-kb-muted space-y-2 list-disc pl-4">
              <li>
                <strong className="text-kb-text">Chrome / Edge (Desktop):</strong> Click the install icon in the address bar or open Menu → <em>Save and share / Install Krikbuzz Live</em>.
              </li>
              <li>
                <strong className="text-kb-text">iOS Safari:</strong> Tap the <em>Share</em> button, then select <em>Add to Home Screen</em>.
              </li>
              <li>
                <strong className="text-kb-text">Android Chrome:</strong> Tap the browser menu (⋮) → <em>Install app</em>.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[40px] rounded-sm bg-kb-accent text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-kb-accent-hover"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
