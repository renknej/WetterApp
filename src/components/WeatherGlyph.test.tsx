import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { WeatherIconCategory } from '../domain/weatherCodes';
import { WeatherGlyph } from './WeatherGlyph';

const CATEGORIES: WeatherIconCategory[] = [
  'clear',
  'partly-cloudy',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'freezing-rain',
  'snow',
  'showers',
  'thunderstorm',
  'unknown',
];

function getSvg(container: HTMLElement): SVGSVGElement {
  const svg = container.querySelector('svg');
  expect(svg).not.toBeNull();
  return svg as SVGSVGElement;
}

describe('WeatherGlyph', () => {
  it.each(CATEGORIES)('rendert für %s ein svg mit data-category', (category) => {
    const { container } = render(<WeatherGlyph category={category} />);
    const svg = getSvg(container);
    expect(svg.getAttribute('data-category')).toBe(category);
    expect(svg.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(svg.getAttribute('width')).toBe('32');
    expect(svg.getAttribute('height')).toBe('32');
    expect(svg.getAttribute('data-time')).toBe('day');
  });

  it('unterscheidet clear zwischen Tag und Nacht', () => {
    const day = render(<WeatherGlyph category="clear" isDay />);
    const daySvg = getSvg(day.container);
    const dayMarkup = daySvg.innerHTML;
    day.unmount();

    const night = render(<WeatherGlyph category="clear" isDay={false} />);
    const nightSvg = getSvg(night.container);
    expect(daySvg.getAttribute('data-time')).toBe('day');
    expect(nightSvg.getAttribute('data-time')).toBe('night');
    expect(nightSvg.innerHTML).not.toBe(dayMarkup);
  });

  it('unterscheidet partly-cloudy zwischen Tag und Nacht', () => {
    const day = render(<WeatherGlyph category="partly-cloudy" isDay />);
    const daySvg = getSvg(day.container);
    const dayMarkup = daySvg.innerHTML;
    day.unmount();

    const night = render(<WeatherGlyph category="partly-cloudy" isDay={false} />);
    const nightSvg = getSvg(night.container);
    expect(daySvg.getAttribute('data-time')).toBe('day');
    expect(nightSvg.getAttribute('data-time')).toBe('night');
    expect(nightSvg.innerHTML).not.toBe(dayMarkup);
  });

  it('exponiert title als role="img" mit zugänglichem Namen', () => {
    const { container } = render(<WeatherGlyph category="rain" title="Regen" />);
    expect(screen.getByRole('img', { name: 'Regen' })).toBe(getSvg(container));
    expect(screen.getByRole('img', { name: 'Regen' }).querySelector('title')).toHaveTextContent(
      'Regen',
    );
  });

  it('ist ohne title aria-hidden', () => {
    const { container } = render(<WeatherGlyph category="clear" />);
    const svg = getSvg(container);
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg.querySelector('title')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('ist bei decorative trotz title aria-hidden', () => {
    const { container } = render(<WeatherGlyph category="snow" title="Schneefall" decorative />);
    const svg = getSvg(container);
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('wendet size und className an', () => {
    const { container } = render(
      <WeatherGlyph category="fog" size={48} className="wetterzeichen" />,
    );
    const svg = getSvg(container);
    expect(svg).toHaveAttribute('width', '48');
    expect(svg).toHaveAttribute('height', '48');
    expect(svg).toHaveClass('wetterzeichen');
  });
});
