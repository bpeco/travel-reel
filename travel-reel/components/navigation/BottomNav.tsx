/**
 * BottomNav Component
 * Custom bottom navigation with glass morphism
 *
 * Features:
 * - Glass morphism background with blur effect
 * - Safe area aware (respects device notches/home indicator)
 * - Haptic feedback on all interactions
 * - Active state highlighting with primary color
 * - Disabled state for Chat (future feature)
 *
 * Design System:
 * - Colors: Light mode palette
 * - Shadows: Card shadow for container
 * - Spacing: Semantic spacing tokens
 * - Border Radius: 3xl for container, 2xl for nav items
 * - Typography: 12px medium for labels
 *
 * Note: FAB is now a separate FloatingActionButton component
 */

import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Home, MessageCircle, User } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  SharedValue,
} from 'react-native-reanimated';

// Design tokens
import {
  colors,
  addOpacity,
  shadows,
  spacing,
  borderRadius,
  fontSize,
  fontFamily,
  springs,
} from '@/constants';

const AnimatedView = Animated.createAnimatedComponent(View);
const AnimatedText = Animated.createAnimatedComponent(Text);

// Persists across remounts so the animation always starts from the previous state
let _lastChatActiveTarget = 0;

// ===== TYPES =====

interface BottomNavProps {
  currentRoute: 'home' | 'chat' | 'profile';
}

interface NavItem {
  id: 'home' | 'chat' | 'profile';
  icon: typeof Home;
  label: string;
  route?: string;
  disabled?: boolean;
}

// ===== NAV ITEMS CONFIGURATION =====

const navItems: NavItem[] = [
  {
    id: 'home',
    icon: Home,
    label: 'Home',
    route: '/(tabs)',
    disabled: false,
  },
  {
    id: 'chat',
    icon: MessageCircle,
    label: 'Chat',
    route: '/(tabs)/chat',
    disabled: false,
  },
  {
    id: 'profile',
    icon: User,
    label: 'Profile',
    route: '/(tabs)/profile',
    disabled: false,
  },
];

// ===== ANIMATED BUTTON COMPONENT =====

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface NavButtonProps {
  item: NavItem;
  isActive: boolean;
  onPress: () => void;
  chatActive: SharedValue<number>;
}

const NavButton: React.FC<NavButtonProps> = ({ item, isActive, onPress, chatActive }) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const innerAnimatedStyle = useAnimatedStyle(() => ({
    paddingVertical: 12 - chatActive.value * 4,
    gap: 2 - chatActive.value * 2,
  }));

  const labelContainerStyle = useAnimatedStyle(() => ({
    height: (1 - chatActive.value) * 16,
  }));

  const labelOpacityStyle = useAnimatedStyle(() => ({
    opacity: 1 - chatActive.value,
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.95, { damping: 15, stiffness: 400 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 400 });
  };

  const handlePress = () => {
    if (item.disabled) return;

    // Haptic feedback
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  const Icon = item.icon;

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={item.disabled}
      style={[animatedStyle, styles.navButton]}
    >
      <AnimatedView
        style={[
          styles.navButtonInner,
          isActive && styles.navButtonActive,
          item.disabled && styles.navButtonDisabled,
          innerAnimatedStyle,
        ]}
      >
        <Icon
          size={22}
          color={
            item.disabled
              ? colors.light.mutedForeground
              : isActive
              ? colors.light.primary
              : colors.light.mutedForeground
          }
          strokeWidth={2}
        />
        <AnimatedView style={[{ overflow: 'hidden' as const }, labelContainerStyle]}>
          <AnimatedText
            style={[
              styles.navLabel,
              isActive && styles.navLabelActive,
              item.disabled && styles.navLabelDisabled,
              labelOpacityStyle,
            ]}
          >
            {item.label}
          </AnimatedText>
        </AnimatedView>
      </AnimatedView>
    </AnimatedPressable>
  );
};


// ===== MAIN COMPONENT =====

export const BottomNav: React.FC<BottomNavProps> = ({
  currentRoute,
}) => {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const chatActive = useSharedValue(_lastChatActiveTarget);

  useEffect(() => {
    const target = currentRoute === 'chat' ? 1 : 0;
    chatActive.value = withSpring(target, springs.snappy);
    _lastChatActiveTarget = target;
  }, [currentRoute]);

  const navItemsAnimatedStyle = useAnimatedStyle(() => ({
    paddingVertical: 4 - chatActive.value * 2,
  }));

  const handleNavPress = (item: NavItem) => {
    if (item.disabled || !item.route) return;
    router.push(item.route as any);
  };

  return (
    <View
      style={[
        styles.container,
        {
          paddingBottom: Math.max(insets.bottom, spacing[2]),
        },
      ]}
    >
      <View style={styles.glassContainer}>
        {/* Navigation Items */}
        <AnimatedView style={[styles.navItemsContainer, navItemsAnimatedStyle]}>
          {navItems.map((item) => (
            <NavButton
              key={item.id}
              item={item}
              isActive={currentRoute === item.id}
              onPress={() => handleNavPress(item)}
              chatActive={chatActive}
            />
          ))}
        </AnimatedView>
      </View>
    </View>
  );
};

// ===== STYLES =====

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing[2],
    paddingTop: spacing[2],
  },
  glassContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: addOpacity(colors.light.border, 0.5),
    borderRadius: borderRadius['3xl'],
    ...shadows.card,
    overflow: 'hidden',
  },
  navItemsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: spacing[1],
  },
  navButton: {
    flex: 1,
  },
  navButtonInner: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[3],
    borderRadius: borderRadius['2xl'],
    backgroundColor: 'transparent',
  },
  navButtonActive: {
    backgroundColor: addOpacity(colors.light.primary, 0.1),
  },
  navButtonDisabled: {
    opacity: 0.4,
  },
  navLabel: {
    fontSize: fontSize.xs,
    fontFamily: fontFamily.medium,
    color: colors.light.mutedForeground,
    textAlign: 'center',
  },
  navLabelActive: {
    color: colors.light.primary,
  },
  navLabelDisabled: {
    color: colors.light.mutedForeground,
  },
});

// ===== EXPORT =====

export default BottomNav;
