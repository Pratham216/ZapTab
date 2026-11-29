import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import {
  NavigationContainer,
  DarkTheme,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import TabNavigator from "./TabNavigator";
import BillReviewScreen from "../screens/BillReviewScreen";
import RoomScreen from "../screens/RoomScreen";
import StatusScreen from "../screens/StatusScreen";
import SignInScreen from "../screens/SignInScreen";
import OnboardingScreen from "../screens/OnboardingScreen";
import GuestJoinScreen from "../screens/GuestJoinScreen";
import { usePendingJoinCode } from "../hooks/usePendingJoinCode";
import {
  AnimatedSplashScreen,
  Button,
  ScreenContainer,
} from "../components";
import { useAuth } from "../contexts/AuthContext";
import { colors, spacing, typography } from "../theme";

export type RootStackParamList = {
  Main: { screen?: "Join"; params?: { code?: string } } | undefined;
  BillReview: { billId: string; focusSplit?: boolean; imageUri?: string };
  Room: { code: string };
  Status: undefined;
};

/** Signed-out visitor who opened an invite link. "Main" is the join form so leaving the room lands back on it. */
export type GuestStackParamList = {
  Main: { code: string };
  Room: { code: string };
  BillReview: { billId: string; focusSplit?: boolean; imageUri?: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const GuestStack = createNativeStackNavigator<GuestStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    text: colors.textPrimary,
    border: colors.border,
    primary: colors.accent,
  },
};

function BootstrapLoading({ message }: { message?: string }) {
  return (
    <ScreenContainer center>
      <ActivityIndicator size="large" color={colors.gold} />
      <Text style={[typography.body, styles.loadingText]}>
        {message ?? "Connecting to ZapTab…"}
      </Text>
    </ScreenContainer>
  );
}

function BootstrapError({
  error,
  onRetry,
}: {
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <ScreenContainer center>
      <Text style={typography.heading}>Something went wrong</Text>
      <Text style={[typography.body, styles.errorText]}>{error}</Text>
      <Button label="Try again" onPress={onRetry} style={styles.retryBtn} />
    </ScreenContainer>
  );
}

function MainAppNavigator({
  joinCode,
  onJoinHandled,
}: {
  joinCode: string | null;
  onJoinHandled: () => void;
}) {
  const [navReady, setNavReady] = useState(false);

  // Invite link opened while signed in: open the Join tab with the code filled in.
  useEffect(() => {
    if (!joinCode || !navReady || !navigationRef.isReady()) return;
    navigationRef.navigate("Main", { screen: "Join", params: { code: joinCode } });
    onJoinHandled();
  }, [joinCode, navReady, onJoinHandled]);

  return (
    <NavigationContainer theme={theme} ref={navigationRef} onReady={() => setNavReady(true)}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "slide_from_right",
        }}
      >
        <Stack.Screen name="Main" component={TabNavigator} />
        <Stack.Screen name="BillReview" component={BillReviewScreen} />
        <Stack.Screen name="Room" component={RoomScreen} />
        <Stack.Screen name="Status" component={StatusScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function GuestJoinNavigator({ code, onSignIn }: { code: string; onSignIn: () => void }) {
  return (
    <NavigationContainer theme={theme}>
      <GuestStack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "slide_from_right",
        }}
      >
        <GuestStack.Screen name="Main" initialParams={{ code }}>
          {(props) => <GuestJoinScreen {...props} onSignIn={onSignIn} />}
        </GuestStack.Screen>
        {/* Room and bill screens are typed for the main stack; the route names and params match. */}
        <GuestStack.Screen name="Room" component={RoomScreen as never} />
        <GuestStack.Screen name="BillReview" component={BillReviewScreen as never} />
      </GuestStack.Navigator>
    </NavigationContainer>
  );
}

export default function AppNavigator() {
  const { phase, error, refresh } = useAuth();
  const pendingJoin = usePendingJoinCode();
  // Code a signed-out visitor is joining as a guest; stays set while they're in the room.
  const [guestJoinCode, setGuestJoinCode] = useState<string | null>(null);

  useEffect(() => {
    if (phase === "sign_in" && pendingJoin.code) {
      setGuestJoinCode(pendingJoin.code);
      pendingJoin.clear();
    }
  }, [phase, pendingJoin]);

  // Once signed in, the guest flow is over.
  useEffect(() => {
    if (phase !== "sign_in") setGuestJoinCode(null);
  }, [phase]);
  const [splashVisible, setSplashVisible] = useState(true);

  const isReady = phase !== "loading" && phase !== "syncing";

  return (
    <View style={styles.rootContainer}>
      {phase === "loading" || phase === "syncing" ? (
        <BootstrapLoading
          message={phase === "syncing" ? "Syncing your account…" : undefined}
        />
      ) : phase === "sign_in" && guestJoinCode ? (
        <GuestJoinNavigator code={guestJoinCode} onSignIn={() => setGuestJoinCode(null)} />
      ) : phase === "sign_in" ? (
        <SignInScreen />
      ) : phase === "onboarding" ? (
        <OnboardingScreen />
      ) : phase === "error" ? (
        <BootstrapError error={error} onRetry={refresh} />
      ) : (
        <MainAppNavigator joinCode={pendingJoin.code} onJoinHandled={pendingJoin.clear} />
      )}

      {splashVisible && (
        <AnimatedSplashScreen
          isReady={isReady}
          onDismiss={() => setSplashVisible(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingText: {
    marginTop: spacing.lg,
  },
  errorText: {
    color: colors.danger,
    textAlign: "center",
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  retryBtn: {
    minWidth: 160,
  },
});
