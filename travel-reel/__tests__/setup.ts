// Mock environment variables
process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';

// Mock react-native-reanimated
jest.mock('react-native-reanimated', () => {
  const { View, Text } = require('react-native');
  return {
    __esModule: true,
    default: {
      createAnimatedComponent: (component: any) => component,
      call: jest.fn(),
      Value: jest.fn(),
      event: jest.fn(),
      add: jest.fn(),
      eq: jest.fn(),
      set: jest.fn(),
      cond: jest.fn(),
      interpolate: jest.fn(),
      View: View,
      Text: Text,
      ScrollView: View,
      FlatList: View,
      Extrapolate: { CLAMP: 'clamp' },
      Transition: { Together: 'together', Out: 'out', In: 'in' },
    },
    useSharedValue: jest.fn((init) => ({ value: init })),
    useAnimatedStyle: jest.fn((fn) => fn()),
    useAnimatedScrollHandler: jest.fn(() => jest.fn()),
    interpolateColor: jest.fn((_value, _inputRange, outputRange) => outputRange[0]),
    withTiming: jest.fn((val, _config, callback) => {
      if (callback) callback(true);
      return val;
    }),
    withSpring: jest.fn((val) => val),
    withRepeat: jest.fn((val) => val),
    withSequence: jest.fn((...vals) => vals[0]),
    withDelay: jest.fn((delay, val) => val),
    interpolate: jest.fn((value, inputRange, outputRange) => {
      // Simple linear interpolation for tests
      if (inputRange.length === 2 && outputRange.length === 2) {
        const ratio = (value - inputRange[0]) / (inputRange[1] - inputRange[0]);
        return outputRange[0] + ratio * (outputRange[1] - outputRange[0]);
      }
      return value;
    }),
    Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
    runOnJS: jest.fn((fn) => fn),
    Easing: {
      linear: jest.fn(),
      ease: jest.fn(),
      bezier: jest.fn(),
      out: jest.fn(() => jest.fn()),
      in: jest.fn(() => jest.fn()),
      inOut: jest.fn(() => jest.fn()),
      quad: jest.fn(),
      cubic: jest.fn(),
    },
    createAnimatedComponent: (component: any) => component,
    FadeIn: { duration: jest.fn().mockReturnThis(), easing: jest.fn().mockReturnThis() },
    FadeInDown: { duration: jest.fn().mockReturnThis(), easing: jest.fn().mockReturnThis() },
    FadeOut: { duration: jest.fn().mockReturnThis(), easing: jest.fn().mockReturnThis() },
    Layout: { springify: jest.fn().mockReturnThis() },
    SlideInRight: { duration: jest.fn().mockReturnThis() },
    SlideOutLeft: { duration: jest.fn().mockReturnThis() },
  };
});

// Mock expo-haptics
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  selectionAsync: jest.fn(),
}));

// Mock expo-video
jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    useVideoPlayer: jest.fn(() => ({
      loop: false,
      muted: false,
      play: jest.fn(),
      pause: jest.fn(),
    })),
    VideoView: (props: any) => React.createElement(View, { testID: 'video-view', ...props }),
  };
});

// Mock expo-linear-gradient
jest.mock('expo-linear-gradient', () => {
  const { View } = require('react-native');
  return { LinearGradient: View };
});

// Mock expo-blur
jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  return { BlurView: View };
});

// Mock expo-image-picker
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  launchImageLibraryAsync: jest.fn().mockResolvedValue({ canceled: true }),
  MediaTypeOptions: { Images: 'Images', Videos: 'Videos', All: 'All' },
}));

// Mock react-native-safe-area-context
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    SafeAreaProvider: ({ children }: any) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

// Mock lucide-react-native
jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MockIcon = (props: any) => React.createElement(View, props);
  return new Proxy({}, {
    get: () => MockIcon,
  });
});

// Mock expo-splash-screen
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(),
  hideAsync: jest.fn(),
}));

// Mock @expo-google-fonts/plus-jakarta-sans
jest.mock('@expo-google-fonts/plus-jakarta-sans', () => ({
  useFonts: jest.fn().mockReturnValue([true, null]),
  PlusJakartaSans_400Regular: 'PlusJakartaSans_400Regular',
  PlusJakartaSans_500Medium: 'PlusJakartaSans_500Medium',
  PlusJakartaSans_600SemiBold: 'PlusJakartaSans_600SemiBold',
  PlusJakartaSans_700Bold: 'PlusJakartaSans_700Bold',
  PlusJakartaSans_800ExtraBold: 'PlusJakartaSans_800ExtraBold',
}));

// Mock react-native-gesture-handler
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  return {
    GestureHandlerRootView: View,
    Swipeable: View,
    DrawerLayout: View,
    State: {},
    PanGestureHandler: View,
    TapGestureHandler: View,
    FlingGestureHandler: View,
    ForceTouchGestureHandler: View,
    LongPressGestureHandler: View,
    NativeViewGestureHandler: View,
    ScrollView: View,
    FlatList: View,
    Directions: {},
    gestureHandlerRootHOC: jest.fn(),
  };
});

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// Mock expo-web-browser
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));

// Mock expo-linking
jest.mock('expo-linking', () => ({
  createURL: jest.fn((path) => `reelify://${path}`),
  getInitialURL: jest.fn().mockResolvedValue(null),
  getLinkingURL: jest.fn().mockReturnValue(null),
  addEventListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
}));

// Mock Supabase
const mockSupabaseAuth = {
  getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
  signUp: jest.fn(),
  signInWithPassword: jest.fn(),
  signOut: jest.fn(),
  signInWithOAuth: jest.fn(),
  signInWithIdToken: jest.fn(),
  setSession: jest.fn(),
  resetPasswordForEmail: jest.fn(),
  updateUser: jest.fn(),
  onAuthStateChange: jest.fn().mockReturnValue({
    data: { subscription: { unsubscribe: jest.fn() } },
  }),
};

const mockSupabaseFrom = jest.fn().mockReturnValue({
  select: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  single: jest.fn().mockResolvedValue({ data: null, error: null }),
});

const mockSupabaseStorage = {
  from: jest.fn(() => ({
    upload: jest.fn().mockResolvedValue({ data: { path: 'test-path' }, error: null }),
    getPublicUrl: jest.fn(() => ({ data: { publicUrl: 'https://test.supabase.co/storage/test-path' } })),
  })),
};

jest.mock('../services/supabase', () => ({
  supabase: {
    auth: mockSupabaseAuth,
    from: mockSupabaseFrom,
    storage: mockSupabaseStorage,
  },
}));

// Mock expo-apple-authentication
jest.mock('expo-apple-authentication', () => ({
  signInAsync: jest.fn(),
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  AppleAuthenticationScope: {
    FULL_NAME: 0,
    EMAIL: 1,
  },
  AppleAuthenticationButtonType: {
    SIGN_IN: 0,
    CONTINUE: 1,
    SIGN_UP: 2,
  },
  AppleAuthenticationButtonStyle: {
    WHITE: 0,
    WHITE_OUTLINE: 1,
    BLACK: 2,
  },
}));

// Mock expo-share-intent
jest.mock('expo-share-intent', () => ({
  useShareIntent: () => ({
    shareIntent: { text: null, type: null },
    resetShareIntent: jest.fn(),
    error: null,
  }),
  ShareIntentProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Mock @react-native-community/datetimepicker
jest.mock('@react-native-community/datetimepicker', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: any) => React.createElement(View, { testID: 'date-picker', ...props }),
  };
});

// Mock react-native-maps
jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');

  const MockMapView = React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({
      fitToCoordinates: jest.fn(),
      animateToRegion: jest.fn(),
    }));
    return React.createElement(View, { testID: 'map-view', ...props }, props.children);
  });

  const MockMarker = (props: any) =>
    React.createElement(View, { testID: 'map-marker', ...props }, props.children);

  const MockCallout = (props: any) =>
    React.createElement(View, { testID: 'map-callout', ...props }, props.children);

  const MockPolyline = (props: any) =>
    React.createElement(View, { testID: 'map-polyline', ...props });

  return {
    __esModule: true,
    default: MockMapView,
    Marker: MockMarker,
    Callout: MockCallout,
    Polyline: MockPolyline,
    PROVIDER_GOOGLE: 'google',
  };
});

// Mock react-native-draggable-flatlist
jest.mock('react-native-draggable-flatlist', () => {
  const React = require('react');
  const { FlatList, View } = require('react-native');

  const DraggableFlatList = (props: any) => {
    // Render as a regular FlatList for testing
    return React.createElement(FlatList, {
      ...props,
      renderItem: (itemInfo: any) => {
        // Simulate the additional props provided by DraggableFlatList
        return props.renderItem({
          ...itemInfo,
          drag: jest.fn(),
          isActive: false,
          getIndex: () => itemInfo.index,
        });
      },
    });
  };

  const ScaleDecorator = ({ children }: any) => React.createElement(View, {}, children);

  return {
    __esModule: true,
    default: DraggableFlatList,
    ScaleDecorator,
  };
});

// Mock expo-audio
jest.mock('expo-audio', () => ({
  useAudioPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn() })),
}));

// Mock posthog-react-native
jest.mock('posthog-react-native', () => ({
  usePostHog: jest.fn(() => ({
    capture: jest.fn(),
    identify: jest.fn(),
    reset: jest.fn(),
  })),
  PostHogProvider: ({ children }: { children: React.ReactNode }) => children,
}));

export { mockSupabaseAuth, mockSupabaseFrom, mockSupabaseStorage };
