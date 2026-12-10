import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/plus-jakarta-sans";
import { createNavigationContainerRef, DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import JibunLogo from "./src/components/JibunLogo";
import { savePushToken } from "./src/lib/api";
import { AuthProvider, useAuth } from "./src/lib/AuthContext";
import { registerBackgroundTelemetry } from "./src/lib/backgroundTasks";
import { getBrutalAlarms, syncAllBrutalAlarmsToNative } from "./src/lib/brutalAlarm";
import { syncAllTelemetry } from "./src/lib/healthSync";
import { getActiveAlarm } from "./src/lib/jibunShield";
import {
  initNotificationChannel,
  registerExpoPushTokenIfPossible,
} from "./src/lib/notifications";
import { ThemeProvider, useTheme } from "./src/lib/ThemeContext";
import AlarmRingScreen from "./src/screens/AlarmRingScreen";
import BrutalAlarmScreen from "./src/screens/BrutalAlarmScreen";
import CalendarScreen from "./src/screens/CalendarScreen";
import FinanceScreen from "./src/screens/FinanceScreen";
import FocusShieldScreen from "./src/screens/FocusShieldScreen";
import FocusStudyScreen from "./src/screens/FocusStudyScreen";
import GoalsScreen from "./src/screens/GoalsScreen";
import HealthWorkoutScreen from "./src/screens/HealthWorkoutScreen";
import HomeScreen from "./src/screens/HomeScreen";
import LoginScreen from "./src/screens/LoginScreen";
import MenuScreen from "./src/screens/MenuScreen";
import NotesScreen from "./src/screens/NotesScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import RegisterScreen from "./src/screens/RegisterScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import SocialScreen from "./src/screens/SocialScreen";
import TasksScreen from "./src/screens/TasksScreen";
import YoutubeShieldScreen from "./src/screens/YoutubeShieldScreen";
import { FONTS, RADII } from "./src/theme";

const Stack = createNativeStackNavigator();
const MenuStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();

const TAB_ICONS = {
  Home: { focused: "today", unfocused: "today-outline" },
  Calendar: { focused: "calendar", unfocused: "calendar-outline" },
  Tasks: { focused: "checkbox", unfocused: "checkbox-outline" },
  Finance: { focused: "wallet", unfocused: "wallet-outline" },
  Menu: { focused: "grid", unfocused: "grid-outline" },
};

function CustomTabButton({ children, onPress, accessibilityState, style, ...rest }) {
  const focused = Boolean(rest["aria-selected"] ?? accessibilityState?.selected);
  const scale = useRef(new Animated.Value(focused ? 1 : 0.94)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: focused ? 1 : 0.94,
      useNativeDriver: true,
      speed: 22,
      bounciness: 6,
    }).start();
  }, [focused, scale]);

  const handlePress = (e) => {
    Haptics.selectionAsync().catch(() => {});
    onPress?.(e);
  };

  return (
    <Pressable
      onPress={handlePress}
      android_ripple={null}
      style={[style, styles.tabPressable]}
    >
      <Animated.View
        style={[
          styles.tabInnerPill,
          {
            backgroundColor: focused ? "rgba(240, 84, 79, 0.14)" : "transparent",
            transform: [{ scale }],
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

function MenuStackScreen() {
  return (
    <MenuStack.Navigator screenOptions={{ headerShown: false }}>
      <MenuStack.Screen name="MenuHome" component={MenuScreen} />
      <MenuStack.Screen name="YoutubeShield" component={YoutubeShieldScreen} />
      <MenuStack.Screen name="BrutalAlarm" component={BrutalAlarmScreen} />
      <MenuStack.Screen name="HealthWorkout" component={HealthWorkoutScreen} />
      <MenuStack.Screen name="FocusShield" component={FocusShieldScreen} />
      <MenuStack.Screen name="FocusStudy" component={FocusStudyScreen} />
      <MenuStack.Screen name="Goals" component={GoalsScreen} />
      <MenuStack.Screen name="Notes" component={NotesScreen} />
      <MenuStack.Screen name="Social" component={SocialScreen} />
      <MenuStack.Screen name="Settings" component={SettingsScreen} />
      <MenuStack.Screen name="Profile" component={ProfileScreen} />
    </MenuStack.Navigator>
  );
}

function MainTabs() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 10);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 58 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
          paddingHorizontal: 6,
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontFamily: FONTS.bold,
          fontSize: 10.5,
          lineHeight: 13,
          marginTop: 2,
          includeFontPadding: false,
          textAlignVertical: "center",
        },
        tabBarButton: (props) => <CustomTabButton {...props} />,
        tabBarIcon: ({ focused, color }) => {
          const iconPair = TAB_ICONS[route.name] || {
            focused: "ellipse",
            unfocused: "ellipse-outline",
          };
          return (
            <Ionicons
              name={focused ? iconPair.focused : iconPair.unfocused}
              size={20}
              color={color}
            />
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: "Hari Ini" }} />
      <Tab.Screen
        name="Calendar"
        component={CalendarScreen}
        options={{ title: "Kalender" }}
      />
      <Tab.Screen name="Tasks" component={TasksScreen} options={{ title: "Tugas" }} />
      <Tab.Screen
        name="Finance"
        component={FinanceScreen}
        options={{ title: "Keuangan" }}
      />
      <Tab.Screen name="Menu" component={MenuStackScreen} options={{ title: "Menu" }} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { user, loading, refreshUser } = useAuth();
  const [activeAlarm, setActiveAlarm] = useState(null);

  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  const checkAlarmState = useCallback(async (incomingUrl = null) => {
    const active = await getActiveAlarm();
    if (active) {
      setActiveAlarm(active);
      return;
    }

    if (incomingUrl && incomingUrl.startsWith("jibun://alarm-ring")) {
      const parsed = Linking.parse(incomingUrl);
      const id = String(parsed?.queryParams?.id || "");
      const saved = await getBrutalAlarms().catch(() => []);
      const found = saved.find((it) => it.id === id);
      setActiveAlarm(
        found || {
          id: id || "alarm",
          title: "Alarm Jibun Aktif",
          missionType: "photo",
        }
      );
    }
  }, []);

  useEffect(() => {
    initNotificationChannel();
    syncAllBrutalAlarmsToNative().catch(() => {});
    registerBackgroundTelemetry().catch(() => {});
    checkAlarmState();

    Linking.getInitialURL().then((url) => {
      if (url) checkAlarmState(url);
    });

    const linkSub = Linking.addEventListener("url", ({ url }) => {
      checkAlarmState(url);
    });
    const appSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        checkAlarmState();
      }
    });

    return () => {
      linkSub.remove();
      appSub.remove();
    };
  }, [checkAlarmState]);

  useEffect(() => {
    if (!user?.id) return undefined;

    registerExpoPushTokenIfPossible(savePushToken);
    syncAllTelemetry({ force: false });

    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        syncAllTelemetry({ force: false });
      }
    });
    return () => sub.remove();
  }, [user?.id]);

  // Tangani ketukan notifikasi Mode M-Banking agar langsung menuju YoutubeShield.
  useEffect(() => {
    if (!user?.id) return undefined;

    const handleNotifResponse = (response) => {
      const data = response?.notification?.request?.content?.data;
      if (data?.route === "YoutubeShield" && navigationRef.isReady()) {
        navigationRef.navigate("Menu", { screen: "YoutubeShield" });
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then((res) => {
        if (res) handleNotifResponse(res);
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener(handleNotifResponse);
    return () => sub.remove();
  }, [user?.id]);

  if (loading || (!fontsLoaded && !fontError)) {
    return (
      <View style={[styles.splash, { backgroundColor: colors.bg }]}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <JibunLogo size={60} />
        <ActivityIndicator size="large" color={colors.brand} style={styles.spinner} />
        <Text
          style={[
            styles.loadingText,
            {
              color: colors.textMuted,
              fontFamily: fontsLoaded ? FONTS.semibold : undefined,
            },
          ]}
        >
          Memuat Jibun...
        </Text>
      </View>
    );
  }

  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.brand,
      background: colors.bg,
      card: colors.card,
      text: colors.text,
      border: colors.border,
      notification: colors.coral,
    },
  };

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme}>
      <StatusBar style={isDark ? "light" : "dark"} />
      {activeAlarm ? (
        <AlarmRingScreen
          alarm={activeAlarm}
          onResolved={() => {
            setActiveAlarm(null);
            if (user?.id) refreshUser?.();
          }}
        />
      ) : user ? (
        <MainTabs />
      ) : (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  spinner: {
    marginTop: 8,
  },
  loadingText: {
    fontSize: 14,
    includeFontPadding: false,
  },
  tabPressable: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  tabInnerPill: {
    width: "92%",
    minHeight: 44,
    paddingVertical: 4,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
