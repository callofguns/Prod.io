import { useEffect, useRef, useState } from 'preact/hooks';
import { NIGHT_SKY, STREET_H, STREET_W, paintNightStreet, paintTaxi } from '../game/art/cityArt';

/** Whole-number zoom, so the street's pixels stay square. */
const zoomFor = () => Math.max(2, Math.floor(window.innerHeight / STREET_H));

/** Bayport at night, drifting slowly past behind the title screen. */
export function StreetBackdrop() {
  const host = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(zoomFor);

  useEffect(() => {
    const street = paintNightStreet();
    const taxi = paintTaxi();
    street.className = 'street-art';
    taxi.className = 'street-taxi';
    host.current?.replaceChildren(street, taxi);
    const onResize = () => setZoom(zoomFor());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <div class="street" style={{ background: NIGHT_SKY }} aria-hidden="true">
      <div class="street-pan" ref={host} style={{ '--z': zoom, width: `${STREET_W * 2 * zoom}px`, height: `${STREET_H * zoom}px` }} />
    </div>
  );
}
