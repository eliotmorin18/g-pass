import { useFonts } from 'expo-font';
import { View } from 'react-native';

import { target } from './src/config/target';
import { distanceMeters, initialBearingDegrees, needleRotationDegrees } from './src/geo/geo';
import { CompassScreen } from './src/ui/CompassScreen';
import { colors, fonts } from './src/ui/theme';
import { MOCK_HEADING_DEGREES, MOCK_POSITION, MOCK_VENUE } from './src/venues/mock';

export default function App() {
  const [fontLoaded, fontError] = useFonts({
    [fonts.mono]: require('./assets/fonts/SpaceMono-Regular.ttf'),
    [fonts.monoBold]: require('./assets/fonts/SpaceMono-Bold.ttf'),
  });

  // Blank screen for the instant the bundled font takes to load.
  if (!fontLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  // Milestone 2: static mock data. Live sensors replace it in milestone 3, venue search in milestone 4.
  const bearing = initialBearingDegrees(MOCK_POSITION, MOCK_VENUE);

  return (
    <CompassScreen
      title={target.appTitle}
      label={target.label}
      venueName={MOCK_VENUE.name}
      distanceMeters={distanceMeters(MOCK_POSITION, MOCK_VENUE)}
      needleRotation={bearing === null ? null : needleRotationDegrees(bearing, MOCK_HEADING_DEGREES)}
      dialRotation={-MOCK_HEADING_DEGREES}
    />
  );
}
