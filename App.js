/**
 * Main App Component
 * 
 * Entry point with providers and navigation.
 */

import React, { useEffect } from 'react';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from './src/contexts/AuthContext';
import { BrandThemeProvider } from './src/contexts/BrandThemeContext';
import AppNavigator from './src/navigation/AppNavigator';
import fontFiles from './src/constants/fontFiles';

// Keep the native splash up until the bundled brand fonts are ready, so the
// first painted text is already in the brand font.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const fontsSettled = fontsLoaded || !!fontError;

  useEffect(() => {
    // On a font error the app falls back to the system font; no new state.
    if (fontsSettled) SplashScreen.hideAsync().catch(() => {});
  }, [fontsSettled]);

  return (
    <AuthProvider>
      {fontsSettled ? (
        <BrandThemeProvider>
          <StatusBar style="light" />
          <AppNavigator />
        </BrandThemeProvider>
      ) : null}
    </AuthProvider>
  );
}
