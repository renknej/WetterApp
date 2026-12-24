import type { WeatherIconCategory } from '../domain/weatherCodes';

export interface WeatherGlyphProps {
  category: WeatherIconCategory;
  isDay?: boolean;
  size?: number;
  title?: string;
  className?: string;
  decorative?: boolean;
}

/**
 * Wetterzeichen im Stil einer Radierung (19. Jahrhundert):
 * monochrome Strichzeichnung mit feinen Linien, Schraffuren und einer
 * Sonne/Mond mit Gesicht. Die Farbe folgt `currentColor` (hell auf dem
 * Hero-Verlauf, dunkel auf Karten).
 */

function Sun() {
  const rays = [];
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const straight = i % 2 === 0;
    const inner = 13;
    const outer = straight ? 19 : 16;
    const x1 = 32 + inner * Math.cos(angle);
    const y1 = 32 + inner * Math.sin(angle);
    const x2 = 32 + outer * Math.cos(angle);
    const y2 = 32 + outer * Math.sin(angle);
    if (straight) {
      rays.push(
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />,
      );
    } else {
      const mx = 32 + ((inner + outer) / 2) * Math.cos(angle) - Math.sin(angle) * 1.6;
      const my = 32 + ((inner + outer) / 2) * Math.sin(angle) + Math.cos(angle) * 1.6;
      rays.push(
        <path
          key={i}
          d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinecap="round"
        />,
      );
    }
  }
  return (
    <g>
      <circle cx="32" cy="32" r="10" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {rays}
      <g fill="currentColor">
        <circle cx="28.5" cy="31" r="1.1" />
        <circle cx="35.5" cy="31" r="1.1" />
      </g>
      <path
        d="M 28 35.5 Q 32 38 36 35.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </g>
  );
}

function Moon() {
  return (
    <g>
      <path
        d="M 45 22 A 15.6 15.6 0 0 0 45 42 A 10.2 10.2 0 0 0 45 22 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <g stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" opacity="0.7">
        <path d="M 27 29 q 3 2 6 0" fill="none" />
        <path d="M 25 34 q 3 2 6 0" fill="none" />
        <path d="M 27 39 q 3 2 6 0" fill="none" />
      </g>
      <g stroke="currentColor" strokeWidth="1" strokeLinecap="round">
        <path d="M 55 20 l 1.4 3.6 L 60 25 l -3.6 1.4 L 55 30 l -1.4 -3.6 L 50 25 l 3.6 -1.4 Z" fill="none" />
        <path d="M 60 40 l 0.9 2.3 L 63 43 l -2.1 0.9 L 60 46 l -0.9 -2.1 L 57 43 l 2.1 -0.9 Z" fill="none" />
      </g>
    </g>
  );
}

function SmallSun() {
  const rays = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const x1 = 22 + 11 * Math.cos(angle);
    const y1 = 22 + 11 * Math.sin(angle);
    const x2 = 22 + 15 * Math.cos(angle);
    const y2 = 22 + 15 * Math.sin(angle);
    rays.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />,
    );
  }
  return (
    <g>
      <circle cx="22" cy="22" r="9" fill="none" stroke="currentColor" strokeWidth="1.4" />
      {rays}
      <g fill="currentColor">
        <circle cx="19" cy="21" r="0.9" />
        <circle cx="25" cy="21" r="0.9" />
      </g>
      <path d="M 19 25 Q 22 27 25 25" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    </g>
  );
}

function SmallMoon() {
  return (
    <g>
      <path
        d="M 30 13 A 12 12 0 0 0 30 31 A 9.4 9.4 0 0 0 30 13 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M 18 21 q 2 1.5 4 0" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.7" />
    </g>
  );
}

function Cloud({ hatch = true, opacity = 1 }: { hatch?: boolean; opacity?: number }) {
  return (
    <g stroke="currentColor" fill="none" strokeWidth="1.5" opacity={opacity} strokeLinejoin="round">
      <path d="M 15 44 L 15 33 A 6 6 0 0 0 27 33 A 8 8 0 0 0 43 33 A 3 3 0 0 0 49 33 L 49 44 Z" />
      {hatch && (
        <g strokeWidth="1" opacity="0.5" strokeLinecap="round">
          <path d="M 19 37 q 3 1.5 6 0" />
          <path d="M 18.5 40 q 3 1.5 6 0" />
        </g>
      )}
    </g>
  );
}

function SmallCloud() {
  return (
    <g stroke="currentColor" fill="none" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M 30 46 L 30 38 A 4.5 4.5 0 0 0 39 38 A 6 6 0 0 0 51 38 A 2.5 2.5 0 0 0 56 38 L 56 46 Z" />
      <g strokeWidth="0.9" opacity="0.5" strokeLinecap="round">
        <path d="M 34 42 q 2 1 4 0" />
      </g>
    </g>
  );
}

function PrecipLines({ y1, y2, slanted = false }: { y1: number; y2: number; slanted?: boolean }) {
  const xs = [22, 32, 42];
  return (
    <g stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
      {xs.map((x) => (
        <line key={x} x1={x} y1={y1} x2={slanted ? x - 4 : x} y2={y2} />
      ))}
    </g>
  );
}

function Snowflake({ x, y }: { x: number; y: number }) {
  return (
    <g stroke="currentColor" strokeWidth="0.9" strokeLinecap="round">
      <line x1={x} y1={y - 3} x2={x} y2={y + 3} />
      <line x1={x - 2.6} y1={y - 1.5} x2={x + 2.6} y2={y + 1.5} />
      <line x1={x - 2.6} y1={y + 1.5} x2={x + 2.6} y2={y - 1.5} />
    </g>
  );
}

function Lightning() {
  return (
    <polyline
      points="34,46 26,55 32,55 28,60 42,48 36,48 40,46"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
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
          <Cloud hatch opacity={0.45} />
          <Cloud />
        </g>
      );
    case 'fog':
      return (
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
          <path d="M 10 22 q 11 -3 22 0 q 11 3 22 0" />
          <path d="M 12 31 q 11 -3 20 0 q 9 3 20 0" />
          <path d="M 10 40 q 11 -3 22 0 q 11 3 22 0" />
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
            <circle cx="22" cy="57" r="1.3" />
            <circle cx="32" cy="57" r="1.3" />
            <circle cx="42" cy="57" r="1.3" />
          </g>
        </g>
      );
    case 'snow':
      return (
        <g>
          <Cloud />
          <Snowflake x={22} y={52} />
          <Snowflake x={32} y={50} />
          <Snowflake x={42} y={52} />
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
          <Lightning />
        </g>
      );
    case 'unknown':
    default:
      return <Cloud hatch opacity={0.55} />;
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
