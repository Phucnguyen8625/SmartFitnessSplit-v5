import Constants from "expo-constants";
import * as N from "expo-notifications";
import { Platform } from "react-native";
const host = Constants.expoConfig?.hostUri?.split(":")[0] || "localhost";
export const base = (
  process.env.EXPO_PUBLIC_API_URL || "http://" + host + ":3000"
).replace(/\/+$/, "");
export async function api(path, body, token) {
  const abort = new AbortController(),
    timeout = setTimeout(() => abort.abort(), path === "avatar" ? 60000 : 12000);
  try {
    const res = await fetch(base + "/api/" + path, {
      method: body ? (path === "profile" ? "PUT" : "POST") : "GET",
      signal: abort.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (token || ""),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok)
      throw Object.assign(Error(data.error || "Lỗi dữ liệu"), {
        status: res.status,
        code: data.code,
        reason: data.reason,
        blockedUntil: data.blockedUntil,
      });
    return data;
  } catch (e) {
    if (e.status) throw e;
    throw Error("Không kết nối được " + base + ". Kiểm tra API và Wi-Fi.");
  } finally {
    clearTimeout(timeout);
  }
}
N.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
export async function reminders(u) {
  const old = await N.getAllScheduledNotificationsAsync();
  for (const n of old)
    if (n.content.data?.fitness)
      await N.cancelScheduledNotificationAsync(n.identifier);
  if (!u?.remind) return;
  if (Platform.OS === "android")
    await N.setNotificationChannelAsync("fitness", {
      name: "Lịch tập",
      importance: N.AndroidImportance.HIGH,
      sound: "default",
    });
  if (!(await N.requestPermissionsAsync()).granted)
    throw Error("Hãy bật thông báo cho Expo Go trong cài đặt điện thoại.");
  for (const x of u.plan.slice(0, 14).filter((x) => x.status === "pending")) {
    const date = new Date(
      Date.parse(x.date + "T" + u.time + ":00+07:00") - 1800000,
    );
    if (date.getTime() > Date.now())
      await N.scheduleNotificationAsync({
        content: {
          title: x.title + " • " + u.time,
          body:
            x.type === "swim"
              ? u.swimText
              : "Còn 30 phút. Chuẩn bị dụng cụ tập nhé!",
          sound: "default",
          data: { fitness: true },
        },
        trigger: {
          type: N.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: "fitness",
        },
      });
  }
}
