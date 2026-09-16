import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <Stack>
        <Stack.Screen name="index" options={{ title: '食べマップ' }} />
      </Stack>
      <StatusBar style="auto" />
    </>
  );
}
