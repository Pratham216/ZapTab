import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { io, type Socket } from "socket.io-client";
import { getApiUrl } from "../lib/config";

let socket: Socket | null = null;

function getSocket(): Socket {
  if (!socket) {
    socket = io(getApiUrl(), {
      transports: ["websocket", "polling"],
    });
  }
  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function useSocket(
  roomCode: string | undefined,
  handlers: {
    onParticipantJoined?: () => void;
    onParticipantLeft?: () => void;
    onItemSelectionChanged?: (data: {
      itemId: string;
      guestId: string;
      participantName: string;
      quantity: number;
    }) => void;
    onPaymentMarked?: () => void;
    onUpiUpdated?: (data: { hostUpiId: string }) => void;
    /** Called after the socket reconnects (or the app returns to foreground), so callers can refetch what they missed. */
    onReconnect?: () => void;
  }
) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!roomCode) return;

    const s = getSocket();
    const code = roomCode.toUpperCase();
    s.emit("room:join", code);

    // Socket.io gives a new server-side socket after every reconnect (network
    // blip, phone backgrounded, server restart), which is in no rooms. Rejoin
    // and let the screen refetch what it missed while disconnected.
    let hasConnectedBefore = s.connected;
    const onConnect = () => {
      s.emit("room:join", code);
      if (hasConnectedBefore) handlersRef.current.onReconnect?.();
      hasConnectedBefore = true;
    };
    s.on("connect", onConnect);

    const onJoin = () => handlersRef.current.onParticipantJoined?.();
    const onLeave = () => handlersRef.current.onParticipantLeft?.();
    const onSelection = (d: {
      itemId: string;
      guestId: string;
      participantName: string;
      quantity: number;
    }) => handlersRef.current.onItemSelectionChanged?.(d);
    const onPayment = () => handlersRef.current.onPaymentMarked?.();
    const onUpi = (d: { hostUpiId: string }) =>
      handlersRef.current.onUpiUpdated?.(d);

    s.on("participant:joined", onJoin);
    s.on("participant:left", onLeave);
    s.on("item:selection-changed", onSelection);
    s.on("payment:marked", onPayment);
    s.on("room:upi-updated", onUpi);

    // Coming back to the foreground: make sure we're connected and catch up.
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (!s.connected) s.connect();
      handlersRef.current.onReconnect?.();
    });

    return () => {
      appStateSub.remove();
      s.off("connect", onConnect);
      s.off("participant:joined", onJoin);
      s.off("participant:left", onLeave);
      s.off("item:selection-changed", onSelection);
      s.off("payment:marked", onPayment);
      s.off("room:upi-updated", onUpi);
      s.emit("room:leave", code);
    };
  }, [roomCode]);
}
