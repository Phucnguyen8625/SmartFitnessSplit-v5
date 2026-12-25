import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as N from "expo-notifications";
import { api } from "./api";

// Use the same native check as expo-notifications. A self-hosted manifest
// can report a different executionEnvironment even inside Expo Go.
export const inExpoGo = isRunningInExpoGo();
export async function demoMessage() {
  if (Platform.OS === "android")
    await N.setNotificationChannelAsync("message-demo", {
      name: "Tin nhắn thử", importance: N.AndroidImportance.HIGH, sound: "default",
    });
  if (!(await N.requestPermissionsAsync()).granted)
    throw Error("Hãy cho phép Expo Go hiển thị thông báo trên màn hình khóa.");
  await N.scheduleNotificationAsync({
    identifier: "message-demo",
    content: {
      title: "Smart Fitness Split",
      body: "Bạn có tin nhắn mới (mô phỏng)",
      sound: "default",
      data: { kind: "message" },
    },
    trigger: {
      type: N.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 15, repeats: false, channelId: "message-demo",
    },
  });
}

export function useMessagePush(session, openInbox) {
  const device = useRef(null);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    if (!session) return;
    let stopped = false;
    function sync() {
      queue.current = queue.current.then(async () => {
        if (stopped) return;
        if (Platform.OS === "android")
          await N.setNotificationChannelAsync("messages", {
            name: "Tin nhắn", importance: N.AndroidImportance.HIGH,
            lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
            sound: "default",
          });
        let permission = await N.getPermissionsAsync();
        if (permission.status === "undetermined")
          permission = await N.requestPermissionsAsync();
        if (!permission.granted || stopped) return;
        const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
        const { data: token } = await N.getExpoPushTokenAsync({ projectId });
        if (stopped) return;
        device.current = token;
        await api("community/push", { token }, session);
      }).catch(e => console.warn("Đăng ký thông báo tin nhắn:", e.message));
    }
    function handle(response) {
      if (response?.notification.request.content.data?.kind !== "message") return;
      N.clearLastNotificationResponse();
      openInbox({ kind: "messages" });
    }
    handle(N.getLastNotificationResponse());
    const taps = N.addNotificationResponseReceivedListener(handle);
    if (inExpoGo) return () => taps.remove();
    sync();
    const changes = N.addPushTokenListener(sync);
    const resume = AppState.addEventListener("change", state => {
      if (state === "active") sync();
    });
    return () => {
      stopped = true;
      taps.remove();
      changes.remove();
      resume.remove();
    };
  }, [session, openInbox]);

  return () => {
    const token = device.current;
    device.current = null;
    if (!session || !token) return;
    queue.current = queue.current.then(() =>
      api("community/push", { token, remove: true }, session)
    ).catch(() => console.warn("Không thể hủy đăng ký thông báo tin nhắn"));
    return queue.current;
  };
}
