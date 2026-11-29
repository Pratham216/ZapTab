import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button, InputField, ScreenContainer } from "../components";
import { joinRoom } from "../api/rooms";
import { saveRoom } from "../lib/history";
import { useAuth } from "../contexts/AuthContext";
import { colors, spacing, typography } from "../theme";
import type { GuestStackParamList } from "../navigation/AppNavigator";

type Props = NativeStackScreenProps<GuestStackParamList, "Main"> & {
  onSignIn: () => void;
};

/**
 * Join a room from an invite link without an account: the person only types
 * their name. Signing in stays available but optional.
 */
export default function GuestJoinScreen({ navigation, route, onSignIn }: Props) {
  const code = route.params.code;
  const { startGuestSession } = useAuth();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    if (!name.trim()) {
      setError("Enter your name so friends know who picked what");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await startGuestSession();
      const { room } = await joinRoom(code, name.trim());
      await saveRoom({
        code: room.code,
        role: "guest",
        restaurantName: room.bill?.restaurantName,
      });
      navigation.navigate("Room", { code: room.code });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join room");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScreenContainer contentStyle={styles.container}>
      <Text style={typography.heading}>Join the bill</Text>
      <Text style={[typography.body, styles.subtitle]}>
        Room code <Text style={styles.code}>{code}</Text>. No account needed.
      </Text>

      <View style={styles.form}>
        <InputField
          label="Your name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Rahul"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label="Join room"
          onPress={handleJoin}
          loading={loading}
          disabled={loading}
          fullWidth
        />
        <Button label="Sign in instead" variant="ghost" onPress={onSignIn} fullWidth />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    justifyContent: "center",
  },
  subtitle: {
    marginTop: spacing.sm,
    color: colors.textMuted,
  },
  code: {
    color: colors.gold,
    fontWeight: "700",
  },
  form: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  error: {
    color: colors.danger,
  },
});
