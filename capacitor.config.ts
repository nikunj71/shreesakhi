import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shreesakhi.boutique',
  appName: 'ShreeSakhi Boutique',
  webDir: 'public',
  server: {
    url: 'https://shreesakhi.vercel.app',
    cleartext: false,
    androidScheme: 'https',
    errorPath: 'offline.html',
    allowNavigation: ['shreesakhi.vercel.app', '*.vercel.app'],
  },
  android: {
    backgroundColor: '#041A17',
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#041A17',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#025151',
    },
  },
};

export default config;
