import { useEffect } from "react";
import { ActivityIndicator, AppState, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DarkTheme, DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import JibunLogo from "./src/components/JibunLogo";
import { savePushToken } from "./src/lib/api";
import { AuthProvider, useAuth } from "./src/lib/AuthContext";
import { autoSyncOnAppOpen } from "./src/lib/healthSync";
import {
  initNotificationChannel,
  registerExpoPushTokenIfPossible,
} from "./src/lib/notifications";
import { ThemeProvider, useTheme } from "./src/lib/ThemeContext";
import LoginScreen from "./src/screens/LoginScreen";
import RegisterScreen from "./src/screens/RegisterScreen";
import TodayScreen from "./src/screens/TodayScreen";
import FocusShieldScreen from "./src/screens/FocusShieldScreen";
import TasksScreen from "./src/screens/TasksScreen";
import SocialScreen from "./src/screens/SocialScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import YoutubeShieldScreen from "./src/screens/YoutubeShieldScreen";

const Stack = createNativeStackNavigator();
const ProfileStack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_ICONS = {
  Today: { focused: "today", unfocused: "today-outline" },
  FocusShield: { focused: "shield-checkmark", unfocused: "shield-checkmark-outline" },
  Tasks: { focused: "checkbox", unfocused: "checkbox-outline" },
  Social: { focused: "people", unfocused: "people-outline" },
  Profile: { focused: "person", unfocused: "person-outline" },
};

function MainTabs() {
  const { colors } = useTheme();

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
          height: 62,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        tabBarIcon: ({ focused, color, size }) => {
          const iconPair = TAB_ICONS[route.name] || {
            focused: "ellipse",
            unfocused: "ellipse-outline",
          };
          return (
            <Ionicons
              name={focused ? iconPair.focused : iconPair.unfocused}
              size={size}
              color={color}
            />
          );
        },
      })}
    >
      <Tab.Screen
        name="Today"
        component={TodayScreen}
        options={{ title: "Hari Ini" }}
      />
      <Tab.Screen
        name="FocusShield"
        component={FocusShieldScreen}
        options={{ title: "Focus Shield" }}
      />
      <Tab.Screen
        name="Tasks"
        component={TasksScreen}
        options={{ title: "Tugas" }}
      />
      <Tab.Screen
        name="Social"
        component={SocialScreen}
        options={{ title: "Sosial" }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileStackScreen}
        options={{ title: "Profil" }}
      />
    </Tab.Navigator>
  );
}

function ProfileStackScreen() {
  return (
    <ProfileStack.Navigator screenOptions={{ headerShown: false }}>
      <ProfileStack.Screen name="ProfileHome" component={ProfileScreen} />
      <ProfileStack.Screen name="YoutubeShield" component={YoutubeShieldScreen} />
    </ProfileStack.Navigator>
  );
}

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { user, loading } = useAuth();

  useEffect(() => {
    initNotificationChannel();
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;

    registerExpoPushTokenIfPossible(savePushToken);
    autoSyncOnAppOpen();

    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        autoSyncOnAppOpen();
      }
    });
    return () => sub.remove();
  }, [user?.id]);

  if (loading) {
    return (
      <View style={[styles.splash, { backgroundColor: colors.bg }]}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <JibunLogo size={56} />
        <ActivityIndicator size="large" color={colors.brand} style={styles.spinner} />
        <Text style={[styles.loadingText, { color: colors.textMuted }]}>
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
    <NavigationContainer theme={navTheme}>
      <StatusBar style={isDark ? "light" : "dark"} />
      {user ? (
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
    fontWeight: "500",
  },
});
