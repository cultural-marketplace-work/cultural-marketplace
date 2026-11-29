'use client';

import dynamic from 'next/dynamic';
import { Map } from 'lucide-react';

const MapViewer = dynamic(() => import('@/components/MapViewer'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[96px] w-full items-center justify-center rounded-md border border-stone-200 bg-stone-100 text-xs text-stone-400">
      <Map className="h-5 w-5 text-ochre-600" aria-hidden="true" />
    </div>
  ),
});

export default function ExperienceMap({
  lat,
  lng,
  locationName,
  artisanPhone,
  height = '240px',
  compact = false,
  allowFullscreen = true,
}: {
  lat?: number | null;
  lng?: number | null;
  locationName?: string | null;
  artisanPhone?: string | null;
  height?: string;
  compact?: boolean;
  allowFullscreen?: boolean;
}) {
  if (compact) {
    // Forces whatever MapViewer renders to fill the small box
    return (
      <div className="h-full w-full overflow-hidden [&>*]:!h-full [&>*]:!w-full [&_.leaflet-container]:!h-full">
        <MapViewer lat={lat} lng={lng} locationName={locationName} artisanPhone={artisanPhone} height={height} allowFullscreen={allowFullscreen} />
      </div>
    );
  }
  return <MapViewer lat={lat} lng={lng} locationName={locationName} artisanPhone={artisanPhone} height={height} allowFullscreen={allowFullscreen} />;
}