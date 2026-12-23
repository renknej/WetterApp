import { formatDateTime } from '../domain/time';
import { useOnline } from '../pwa/useOnline';

export interface OfflineBannerProps {
  /** Ob für den aktuellen Ort bereits Daten vorhanden sind (nur `variant: "data"`). */
  hasData?: boolean;
  /** Letzter erfolgreicher Abruf in Millisekunden (nur `variant: "data"`). */
  dataUpdatedAt?: number | null;
  /** IANA-Zeitzone für die Zeitangabe (nur `variant: "data"`). */
  timezone: string;
  /** 12-Stunden-Uhr verwenden (nur `variant: "data"`). */
  hour12?: boolean;
  variant?: 'data' | 'plain';
  className?: string;
}

/** Dezente Offline-Meldung (Tokens, gestrichelte Linie); online wird nichts gerendert. */
export function OfflineBanner({
  hasData,
  dataUpdatedAt,
  timezone,
  hour12 = false,
  variant = 'data',
  className,
}: OfflineBannerProps) {
  const online = useOnline();
  if (online) return null;

  let message: string;
  if (variant === 'plain') {
    message = 'Offline – Änderungen werden nur lokal gespeichert.';
  } else if (hasData && dataUpdatedAt !== undefined && dataUpdatedAt !== null) {
    message = `Offline – Daten vom ${formatDateTime(Math.floor(dataUpdatedAt / 1000), timezone, hour12)}`;
  } else {
    message = 'Offline – noch keine gespeicherten Daten für diesen Ort.';
  }

  return (
    <p
      role="status"
      aria-live="polite"
      className={className}
      style={{
        borderTop: '1px dashed var(--line)',
        color: 'var(--ink)',
        margin: 0,
        paddingBlock: '0.5rem',
      }}
    >
      {message}
    </p>
  );
}
