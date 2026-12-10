import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { target } from './src/config/target';
import { HeadingFeed } from './src/sensors/headingFeed';
import { useHeading } from './src/sensors/useHeading';
import { useLocation } from './src/sensors/useLocation';
import { buildCompassView } from './src/ui/compassView';
import { CompassScreen } from './src/ui/CompassScreen';
import { colors, fonts } from './src/ui/theme';
import { MOCK_DESTINATION } from './src/venues/mock';

export default function App() {
  const [fontLoaded, fontError] = useFonts({
    [fonts.mono]: require('./assets/fonts/SpaceMono-Regular.ttf'),
    [fonts.monoBold]: require('./assets/fonts/SpaceMono-Bold.ttf'),
  });

  const location = useLocation();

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

  // Milestone 3: live GPS and heading, fixed test destination (venue search comes in milestone 4).
  const view = buildCompassView(location, heading, MOCK_DESTINATION);

  return (
    <CompassScreen
      title={target.appTitle}
      label={target.label}
      venueName={MOCK_DESTINATION.name}
      distanceMeters={view.distanceMeters}
      headingFeed={headingFeed}
      needleBearing={view.needleBearing}
      notice={view.notice}
    />
  );
}
