import { useCallback, useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { parseJoinCode } from "../lib/deepLinks";

/**
 * Room code from the link that opened the app (cold start) or that was opened
 * while the app was running. Call `clear` once the join has been handled.
 */
export function usePendingJoinCode() {
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Linking.getInitialURL().then((url) => {
      const found = parseJoinCode(url);
      if (!cancelled && found) setCode(found);
    });
    const sub = Linking.addEventListener("url", ({ url }) => {
      const found = parseJoinCode(url);
      if (found) setCode(found);
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  const clear = useCallback(() => setCode(null), []);
  return { code, clear };
}
