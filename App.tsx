import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { target } from './src/config/target';
import { HeadingFeed } from './src/sensors/headingFeed';
import { useHeading } from './src/sensors/useHeading';
import { useLocation } from './src/sensors/useLocation';
import { buildCompassView } from './src/ui/compassView';
import { CompassScreen } from './src/ui/CompassScreen';
import { DebugReadout } from './src/ui/DebugReadout';
import { colors, fonts } from './src/ui/theme';
import { useNearestVenue } from './src/venues/useNearestVenue';

export default function App() {
  const [fontLoaded, fontError] = useFonts({
    [fonts.mono]: require('./assets/fonts/SpaceMono-Regular.ttf'),
    [fonts.monoBold]: require('./assets/fonts/SpaceMono-Bold.ttf'),
  });

  const [location, refreshLocation] = useLocation();
  // Recomputed from the cached venue list at every GPS fix; fetches only when needed.
  const [search, refreshSearch] = useNearestVenue(
    location.status === 'tracking' ? location.position : null,
  );
  // New search now, and a fresh GPS fix. Ignored while a search is out or right after
  // another refresh, so repeated taps do nothing.
  const refresh = () => {
    if (refreshSearch()) refreshLocation();
  };

  // Heading readings go straight to the dial and needle animations through this feed,
  // without re-rendering anything.
  const [headingFeed] = useState(() => new HeadingFeed());
  // Heading updates need location permission, so start them once it's granted.
  const heading = useHeading(
    location.status === 'waiting' || location.status === 'tracking',
    (reading) => headingFeed.push(reading.degrees),
  );

  // Without a heading, the dial rests north-up.
  useEffect(() => {
    if (heading.status !== 'tracking') headingFeed.push(null);
  }, [heading.status, headingFeed]);

  // Blank screen for the instant the bundled font takes to load.
  if (!fontLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  const venue = search.status === 'found' ? search.venue : null;
  const view = buildCompassView(location, heading, venue);

  return (
    <>
      <CompassScreen
        title={target.appTitle}
        label={target.label}
        venueName={search.status === 'found' ? search.venue.name : target.messages[search.status]}
        distanceMeters={view.distanceMeters}
        headingFeed={headingFeed}
        needleBearing={view.needleBearing}
        // Searching, or nothing within reach: the needle turns slowly, unless a sensor notice
        // needs the dial.
        needleSpinning={
          (search.status === 'searching' || search.status === 'notFound') && view.notice === null
        }
        notice={view.notice}
        onRefresh={refresh}
      />
      {/* TEMPORARY (web W1): raw sensor values with ?debug in the URL; nothing on native. */}
      <DebugReadout
        location={location}
        heading={heading}
        needleBearing={view.needleBearing}
        headingFeed={headingFeed}
      />
    </>
  );
}
