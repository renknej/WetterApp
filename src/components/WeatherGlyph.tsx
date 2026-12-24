import type { WeatherIconCategory } from '../domain/weatherCodes';

export interface WeatherGlyphProps {
  category: WeatherIconCategory;
  isDay?: boolean;
  size?: number;
  title?: string;
  className?: string;
  decorative?: boolean;
}

// Sonne/Mond farbig; Wolken, Regen und Schnee übernehmen `currentColor`,
// damit das Zeichen sowohl auf Verlaufs-Hero (weiße Schrift) als auch auf
// Karten (Tinte) kontrastreich bleibt.
const SUN = 'var(--glyph-sun)';
const MOON = 'var(--glyph-moon)';

function Sun() {
  return (
    <g>
      <circle cx="32" cy="32" r="12" fill={SUN} />
      <g stroke={SUN} strokeWidth="3">
        <line x1="32" y1="10" x2="32" y2="16" />
        <line x1="32" y1="48" x2="32" y2="54" />
        <line x1="10" y1="32" x2="16" y2="32" />
        <line x1="48" y1="32" x2="54" y2="32" />
        <line x1="16" y1="16" x2="20" y2="20" />
        <line x1="48" y1="16" x2="44" y2="20" />
        <line x1="16" y1="48" x2="20" y2="44" />
        <line x1="48" y1="48" x2="44" y2="44" />
      </g>
    </g>
  );
}

function Moon() {
  return (
    <g>
      <circle cx="32" cy="32" r="13" fill={MOON} />
      <circle cx="27" cy="28" r="2.2" fill="rgba(0,0,0,0.18)" />
      <circle cx="36" cy="36" r="1.8" fill="rgba(0,0,0,0.18)" />
    </g>
  );
}

function SmallSun() {
  return (
    <g>
      <circle cx="22" cy="22" r="10" fill={SUN} />
      <g stroke={SUN} strokeWidth="3">
        <line x1="22" y1="6" x2="22" y2="11" />
        <line x1="36" y1="12" x2="33" y2="15" />
        <line x1="8" y1="22" x2="11" y2="22" />
        <line x1="11" y1="11" x2="14" y2="14" />
        <line x1="11" y1="33" x2="14" y2="30" />
      </g>
    </g>
  );
}

function SmallMoon() {
  return (
    <g>
      <circle cx="22" cy="22" r="10" fill={MOON} />
      <circle cx="18" cy="19" r="2" fill="rgba(0,0,0,0.18)" />
    </g>
  );
}

function Cloud({ opacity = 1 }: { opacity?: number }) {
  return (
    <g fill="currentColor" opacity={opacity}>
      <circle cx="24" cy="32" r="9" />
      <circle cx="34" cy="28" r="11" />
      <circle cx="44" cy="33" r="8" />
      <rect x="14" y="32" width="38" height="12" />
    </g>
  );
}

function SmallCloud() {
  return (
    <g fill="currentColor">
      <circle cx="34" cy="36" r="7" />
      <circle cx="42" cy="33" r="8" />
      <circle cx="49" cy="37" r="6" />
      <rect x="26" y="36" width="29" height="10" />
    </g>
  );
}

function PrecipLines({ y1, y2, slanted = false }: { y1: number; y2: number; slanted?: boolean }) {
  const xs = [22, 32, 42];
  return (
    <g stroke="currentColor" strokeWidth="3">
      {xs.map((x) => (
        <line key={x} x1={slanted ? x : x} y1={y1} x2={slanted ? x - 4 : x} y2={y2} />
      ))}
    </g>
  );
}

function renderGlyph(category: WeatherIconCategory, isDay: boolean) {
  switch (category) {
    case 'clear':
      return isDay ? <Sun /> : <Moon />;
    case 'partly-cloudy':
      return (
        <g>
          {isDay ? <SmallSun /> : <SmallMoon />}
          <SmallCloud />
        </g>
      );
    case 'cloudy':
      return (
        <g>
          <Cloud opacity={0.4} />
          <Cloud />
        </g>
      );
    case 'fog':
      return (
        <g fill="currentColor">
          <rect x="10" y="20" width="44" height="4" />
          <rect x="10" y="30" width="44" height="4" />
          <rect x="10" y="40" width="44" height="4" />
        </g>
      );
    case 'drizzle':
      return (
        <g>
          <Cloud />
          <PrecipLines y1={48} y2={54} />
        </g>
      );
    case 'rain':
      return (
        <g>
          <Cloud />
          <PrecipLines y1={48} y2={56} />
        </g>
      );
    case 'freezing-rain':
      return (
        <g>
          <Cloud />
          <PrecipLines y1={48} y2={53} />
          <g fill="currentColor">
            <circle cx="22" cy="57" r="1.8" />
            <circle cx="32" cy="57" r="1.8" />
            <circle cx="42" cy="57" r="1.8" />
          </g>
        </g>
      );
    case 'snow':
      return (
        <g>
          <Cloud />
          <g fill="currentColor">
            <circle cx="22" cy="51" r="2.5" />
            <circle cx="32" cy="48" r="2.5" />
            <circle cx="42" cy="51" r="2.5" />
            <circle cx="27" cy="55" r="2.5" />
            <circle cx="37" cy="55" r="2.5" />
          </g>
        </g>
      );
    case 'showers':
      return (
        <g>
          <Cloud />
          <PrecipLines y1={48} y2={56} slanted />
        </g>
      );
    case 'thunderstorm':
      return (
        <g>
          <Cloud />
          <polygon points="34,44 26,55 32,55 28,60 42,47 35,47 40,44" fill={SUN} />
        </g>
      );
    case 'unknown':
    default:
      return <Cloud opacity={0.55} />;
  }
}

export function WeatherGlyph({
  category,
  isDay = true,
  size = 32,
  title,
  className,
  decorative = false,
}: WeatherGlyphProps) {
  const accessible = !decorative && title !== undefined && title !== '';

  if (!accessible) {
    return (
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        className={className}
        data-category={category}
        data-time={isDay ? 'day' : 'night'}
        aria-hidden="true"
        focusable="false"
      >
        {renderGlyph(category, isDay)}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      data-category={category}
      data-time={isDay ? 'day' : 'night'}
      role="img"
    >
      <title>{title}</title>
      {renderGlyph(category, isDay)}
    </svg>
  );
}
