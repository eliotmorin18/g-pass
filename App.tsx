import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, Text, View } from 'react-native';

// Milestone 0 placeholder: confirms the project runs in Expo Go.
// The compass UI replaces this screen in milestone 2.
export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Guinness Compass</Text>
      <Text style={styles.subtitle}>Setup complete</Text>
      <StatusBar style="dark" />
    </View>
  );
}

const serif = Platform.select({ ios: 'Georgia', default: 'serif' });

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4ECD8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: serif,
    fontSize: 28,
    color: '#1A1A1A',
  },
  subtitle: {
    fontFamily: serif,
    fontSize: 14,
    fontStyle: 'italic',
    color: '#9C7A3C',
    marginTop: 8,
  },
});
