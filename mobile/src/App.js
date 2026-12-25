import { Community } from "./screens/Community";
import { Inbox, InboxButtons, InboxHeadline } from "./screens/Inbox";
import { useInbox } from "./services/useInbox";
import { useMessagePush, demoMessage, inExpoGo } from "./services/useMessagePush";
import { cancelScheduledNotificationAsync } from "expo-notifications";
import { Password } from "./screens/Insights";
import { Palette, usePalette } from "./components/ui";
import { Avatar, AvatarSession } from "./components/Social";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  ScrollView,
  StatusBar,
  Linking,
  Pressable,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  AppState,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import {
  CalendarDays,
  Camera,
  Dumbbell,
  Timer as Clock,
  ChartColumn,
  UserRound,
  Users,
  Sun,
  Moon,
} from "lucide-react-native";
import {
  T,
  H,
  B,
  Field,
  Form,
  row,
  spread,
  bg,
  panel,
  muted,
  lime,
  blue,
  card,
} from "./components/ui";
import { Print } from "./components/Art";
import { Home, Library, Player, Stats } from "./screens/Workouts";
import { Timer, Awake, useTimer } from "./components/Timer";
import { api, base, reminders } from "./services/api";
const tabs = ["Lịch tập", "Kho bài", "Đồng hồ", "Tiến độ", "Hồ sơ"],
  icons = [CalendarDays, Dumbbell, Clock, ChartColumn, UserRound];
const navigation = [0, 6, 1, 2, 3, 4];
const initial = {
  name: "",
  username: "",
  email: "",
  password: "",
  height: "170",
  weight: "65",
  days: 4,
  maxKg: "15",
  city: "Hanoi",
  gear: ["Tạ đơn", "Xà đơn", "Hồ bơi"],
  time: "18:30",
  remind: true,
};
function Main({ switchTheme }) {
  const { bg, lime, blue, muted, panel, card, light, edge } = usePalette();
  const [weather, setWeather] = useState();
  const [communityRefresh, setCommunityRefresh] = useState(0);
  const [inboxView, setInboxView] = useState(null);
  const [notice, setNotice] = useState(null);
  const [blockNotice, setBlockNotice] = useState(null);
  useEffect(() => {
    if (!blockNotice?.blockedUntil) return;
    let timeout;
    function checkExpiry() {
      const remaining = Date.parse(blockNotice.blockedUntil) - Date.now();
      if (remaining <= 0) setBlockNotice(null);
      else timeout = setTimeout(checkExpiry, Math.min(remaining, 2147483647));
    }
    checkExpiry();
    const sub = AppState.addEventListener("change", state => {
      if (state === "active") {
        clearTimeout(timeout);
        checkExpiry();
      }
    });
    return () => { clearTimeout(timeout); sub.remove(); };
  }, [blockNotice]);

  const [tab, setTab] = useState(0),
    [u, user] = useState(null),
    [catalog, cat] = useState({ equipment: [], exercises: [], tips: [] }),
    [busy, setBusy] = useState(false),
    [err, error] = useState(""),
    [signup, register] = useState(false),
    [f, form] = useState(initial),
    [challenge, ask] = useState({}),
    [d, draft] = useState(null);
  const token = useRef(""),
    lock = useRef(false),
    scroll = useRef(null),
    last = useRef(""),
    timer = useTimer();
  const inbox = useInbox(u ? token.current : "", logout);
  const unregisterPush = useMessagePush(u ? token.current : "", setInboxView);
  function go(k) {
    setNotice(null);
    setTab(k);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  async function logout(session = token.current, failure) {
    if (!session || session !== token.current) return;
    // Invalidate the session before any async cleanup or late API responses.
    token.current = "";
    last.current = "";
    error("");
    setBlockNotice(failure?.code === "ACCOUNT_BLOCKED" ? failure : null);
    setInboxView(null);
    user(null);
    draft(null);
    form(initial);
    register(false);
    timer.reset(90);
    go(0);
    const removal = unregisterPush();
    if (inExpoGo) cancelScheduledNotificationAsync("message-demo").catch(() => {});
    await SecureStore.deleteItemAsync("fitnessToken");
    await reminders(null).catch(() => {});
    await removal;
  }
  function sync(data, edit = true, completed = false) {
    if (!token.current) return;
    const x = data.plan[0];
    if (
      !completed &&
      d &&
      (x.date !== d.date ||
        x.type !== d.type ||
        x.status !== "pending" ||
        JSON.stringify(x.moves) !== JSON.stringify(d.moves))
    ) {
      draft(null);
      go(0);
      Alert.alert("Lịch đã thay đổi", "Kiểm tra lại buổi hôm nay.");
    }
    user(data);
    if (edit) {
      const values = {};
      for (const k of [...Object.keys(initial), "phone", "chat"])
        values[k] = data[k];
      form(values);
    }
    const key = JSON.stringify([
      data.time,
      data.remind,
      data.swimText,
      data.plan.map((x) => [x.date, x.type, x.status]),
    ]);
    if (key !== last.current) {
      last.current = key;
      reminders(data).catch((e) => {
        last.current = "";
        Alert.alert("Nhắc lịch", e.message);
      });
    }
  }
  async function run(fn, silent = false) {
    if (lock.current) return;
    const session = token.current;
    lock.current = true;
    if (!silent) setBusy(true);
    error("");
    try {
      await fn();
    } catch (e) {
      if (session && !token.current) return;
      if (e.code === "ACCOUNT_BLOCKED") {
        if (token.current) await logout(token.current, e);
        else {
          setBlockNotice(e);
          go(0);
        }
        return;
      }
      if (e.status === 401 && token.current) await logout();
      error(e.message);
      if (!silent) Alert.alert("Smart Fitness", e.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function reload(first = false) {
    await run(async () => {
      if (first)
        token.current = (await SecureStore.getItemAsync("fitnessToken")) || "";
      cat(await api("catalog"));
      if (token.current)
        sync(await api("me", null, token.current), first || !u);
      else ask(await api("challenge"));
    }, first || !!u);
  }
  useEffect(() => {
    reload(true);
  }, []);
  useEffect(() => {
    if (!u) return;
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") reload();
    });
    const id = setInterval(() => reload(), 60000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, [u, d]);
  const auth = () =>
    run(async () => {
      setBlockNotice(null);
      let data;
      try {
        data = signup
          ? await api("register", { ...f, proof: challenge.proof })
          : await api("login", { username: f.username, password: f.password });
      } catch (e) {
        if (signup) ask(await api("challenge"));
        throw e;
      }
      token.current = data.token;
      await SecureStore.setItemAsync("fitnessToken", data.token);
      sync(signup ? data : await api("me", null, data.token));
      go(0);
    });
  function mutate(path, body) {
    run(async () => {
      const data = await api(path, body, token.current);
      if (!token.current) return;
      if (path === "workout-logs" || path === "skip") {
        draft(null);
        timer.reset(90);
      }
      sync(data, true, path === "workout-logs");
      go(path === "workout-logs" ? 3 : 0);
      if (path === "profile") Alert.alert("Đã lưu hồ sơ");
    });
  }
  function changeAvatar(remove = false) {
    const session = token.current;
    const save = () => run(async () => {
      let image = null;
      if (!remove) {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.8,
          base64: true,
          preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        });
        if (result.canceled) return;
        image = result.assets[0]?.base64;
        if (!image) throw Error("Không thể đọc ảnh. Vui lòng chọn ảnh khác.");
        if (image.length > 8 * 1024 * 1024) throw Error("Ảnh đại diện tối đa 6 MB. Vui lòng chọn ảnh nhỏ hơn.");
      }
      if (!session || token.current !== session) return;
      const { avatarId } = await api("avatar", { image }, session);
      if (token.current === session) user(current => current && { ...current, avatarId });
    });
    if (!remove) return save();
    Alert.alert("Gỡ ảnh đại diện?", "Ảnh sẽ được thay bằng chữ cái đầu trong tên của bạn.", [
      { text: "Hủy", style: "cancel" },
      { text: "Gỡ ảnh", style: "destructive", onPress: save },
    ]);
  }
  function telegram(action) {
    run(async () => {
      const data = await api("telegram/" + action, {}, token.current);
      if (!token.current) return;
      if (action === "link") {
        await Linking.openURL(data.url);
      }
      if (action === "test") Alert.alert("Đã gửi tin thử");
      if (action === "unlink") sync(data, false);
    });
  }
  async function getWeather() {
    if (!token.current) return;
    const lastToken = token.current;
    try {
      const result = await api("weather", null, lastToken);
      if (lastToken === token.current) setWeather(result.forecast ?? null);
    } catch (e) {
      if (lastToken !== token.current) return;
      if (e.status === 401) await logout(lastToken, e);
      else setWeather(null);
    }
  }
  useEffect(() => {
    setWeather(undefined);
    if (!u?.id) return;
    getWeather();
    const id = setInterval(getWeather, 900000);
    return () => clearInterval(id);
  }, [u?.id, u?.city]);
  function password(body, done) {
    run(async () => {
      const next = await api("password", body, token.current);
      if (!token.current) return;
      token.current = next.token;
      await SecureStore.setItemAsync("fitnessToken", next.token);
      done();
      Alert.alert("Đã đổi mật khẩu", "Các thiết bị khác cần đăng nhập lại.");
    });
  }
  function open() {
    const x = u.plan[0];
    if (!d)
      draft({
        ...x,
        rows: x.moves.map((e) => ({ ...e, sets: 0, rpe: "7" })),
        meters: "",
        minutes: "",
        feedback: "",
      });
    go(5);
  }
  return (
    <AvatarSession.Provider value={u ? token.current : ""}>
    <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar barStyle={light ? "dark-content" : "light-content"} />
      {timer.running && <Awake />}
      {u && inboxView && (
        <Inbox
          key={u.id}
          initial={inboxView}
          inbox={inbox}
          notes={u.notes || []}
          close={() => setInboxView(null)}
          visit={(item) => {
            setInboxView(null);
            go(6);
            setNotice({ ...item, visit: Date.now() });
          }}
        />
      )}
      <KeyboardAvoidingView
        style={{ flex: 1, display: inboxView ? "none" : "flex" }}
        enabled={!inboxView}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={{ ...row, gap: 2, paddingLeft: 19, paddingRight: 12, paddingVertical: 9 }}>
          <View style={{ ...row, flex: 1 }}>
            <View style={{ ...row, gap: 3, transform: [{ skewX: "-18deg" }] }}>
              {[13, 21, 17].map((h) => (
                <View
                  key={h}
                  style={{ height: h, width: 6, backgroundColor: lime }}
                />
              ))}
            </View>
            {busy ? (
              <T color={muted}>Đang tải…</T>
            ) : timer.running && tab !== 5 ? (
              <Pressable onPress={() => go(2)} hitSlop={8}>
                <T b color={lime}>{timer.label}</T>
              </Pressable>
            ) : (
              <InboxHeadline counts={u && !inboxView && inbox.ready ? inbox.counts : null} open={setInboxView}>
                <T size={13} b numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, letterSpacing: 1 }}>
                  SMART FITNESS <T b size={13} color={lime}>SPLIT</T>
                </T>
              </InboxHeadline>
            )}
          </View>
          {u && <InboxButtons counts={inbox.counts} open={setInboxView} />}
          <Pressable
            accessibilityLabel="Đổi giao diện"
            onPress={switchTheme}
            style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            {light ? <Moon color={muted} size={21} /> : <Sun color={muted} size={22} />}
          </Pressable>
        </View>
        {!!err && (
          <Pressable
            style={{
              padding: 12,
              backgroundColor: light ? "#ffdadf" : "#532836",
            }}
            onPress={() => reload()}
          >
            <T size={13}>{err} · Chạm để tải lại</T>
          </Pressable>
        )}
        {tab === 5 && timer.running && (
          <View
            style={{
              ...spread,
              backgroundColor: panel,
              paddingHorizontal: 20,
              paddingVertical: 5,
            }}
          >
            <T color={lime} b>
              {timer.duration ? "Nghỉ giữa hiệp" : "Bấm giờ"} · {timer.label}
            </T>
            <B compact title="Tạm dừng" on={timer.toggle} />
          </View>
        )}
        {d && tab !== 5 && tab !== 0 && (
          <B
            style={{ marginHorizontal: 18, marginBottom: 6 }}
            compact
            title="Tiếp tục buổi tập"
            primary
            on={() => go(5)}
          />
        )}
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              tintColor={lime}
              refreshing={busy}
              onRefresh={() =>
                tab === 6 ? setCommunityRefresh((n) => n + 1) : reload()
              }
            />
          }
          contentContainerStyle={{
            width: "100%",
            maxWidth: 620,
            alignSelf: "center",
            paddingHorizontal: 18,
            paddingTop: 8,
            paddingBottom: 48,
            gap: 18,
          }}
        >
          {!u && tab !== 1 ? (
            <>
              {blockNotice ? (
                <View
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                  style={{ padding: 18, gap: 8, borderRadius: 18, backgroundColor: light ? "#ffdadf" : "#532836" }}
                >
                  <T b size={18}>Tài khoản đã bị khóa</T>
                  {!!blockNotice.reason && <T><T b>Lý do: </T>{blockNotice.reason}</T>}
                  <T b>{blockNotice.blockedUntil
                    ? "Tự động mở khóa lúc " + new Date(blockNotice.blockedUntil).toLocaleString("vi-VN")
                    : "Khóa đến khi quản trị viên mở lại"}</T>
                  <T size={13}>Vui lòng liên hệ quản trị viên để được hỗ trợ.</T>
                </View>
              ) : !signup && (
                <View
                  style={{
                    backgroundColor: lime,
                    padding: 18,
                    borderRadius: 20,
                    ...row,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <T color={bg} size={34} b>
                      Tập đúng{"\n"}nhịp.
                    </T>
                  </View>
                  <View style={{ width: "42%", aspectRatio: 1.15 }}>
                    <Print />
                  </View>
                </View>
              )}
              <View style={{ gap: 5 }}>
                <T b size={28}>
                  {signup ? "Tạo hồ sơ" : "Đăng nhập"}
                </T>
                <T color={muted}>
                  {signup
                    ? "Chọn dụng cụ và số buổi để tạo lịch đầu tiên."
                    : "Mở lịch tập và theo dõi tiến độ của bạn."}
                </T>
              </View>
              {signup ? (
                <>
                  <Form signup gear={catalog.equipment} form={f} set={form} />
                  <Field
                    label={"Xác nhận · " + (challenge.question || "…") + " = ?"}
                    numeric
                    value={f.answer}
                    set={(answer) => form({ ...f, answer })}
                  />
                </>
              ) : (
                <>
                  <Field
                    label="Tên đăng nhập hoặc email"
                    value={f.username}
                    set={(username) => form({ ...f, username })}
                  />
                  <Field
                    label="Mật khẩu"
                    secureTextEntry
                    value={f.password}
                    set={(password) => form({ ...f, password })}
                  />
                </>
              )}
              <B
                primary
                title={signup ? "Đăng ký và tạo lịch" : "Đăng nhập"}
                on={auth}
                disabled={busy}
              />
              <B
                title={
                  signup ? "Đã có tài khoản? Đăng nhập" : "Tạo tài khoản mới"
                }
                on={() => {
                  setBlockNotice(null);
                  register(!signup);
                  go(0);
                  error("");
                }}
              />
              <Pressable onPress={() => go(1)}>
                <T color={blue} style={{ textAlign: "center", padding: 9 }}>
                  Xem kho bài tập với tư cách khách
                </T>
              </Pressable>
            </>
          ) : (
            <>
              {tab > 0 && tab < 5 && (
                <T size={28} b>
                  {tabs[tab]}
                </T>
              )}
              {!u && <B title="Quay lại đăng nhập" on={() => go(0)} />}
              {tab === 0 && (
                <Home
                  key={u.today}
                  u={u}
                  tips={catalog.tips}
                  draft={d}
                  weather={weather}
                  refreshWeather={getWeather}
                  open={open}
                  skip={() => mutate("skip", { date: u.today })}
                />
              )}
              {tab === 1 && <Library catalog={catalog} />}
              {tab === 2 && <Timer timer={timer} />}
              {tab === 3 && <Stats u={u} />}
              {tab === 4 && (
                <>
                  <View style={{ ...card, ...row, gap: 18 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Đổi ảnh đại diện"
                      disabled={busy}
                      onPress={() => changeAvatar()}
                    >
                      <Avatar person={u} size={82} />
                      <View
                        style={{ position: "absolute", bottom: -2, right: -2, borderRadius: 18,
                          padding: 6, backgroundColor: lime, borderWidth: 3, borderColor: panel }}
                      >
                        <Camera size={16} color={bg} />
                      </View>
                    </Pressable>
                    <View style={{ flex: 1, gap: 3 }}>
                      <H>{u.username}</H>
                      <T color={muted} size={13}>{u.email}</T>
                      <View style={{ ...row, gap: 16, flexWrap: "wrap" }}>
                        <Pressable accessibilityRole="button" disabled={busy} onPress={() => changeAvatar()}
                          style={{ paddingVertical: 10 }}>
                          <T b size={14} color={lime}>{u.avatarId ? "Đổi ảnh" : "Thêm ảnh"}</T>
                        </Pressable>
                        {!!u.avatarId && (
                          <Pressable accessibilityRole="button" disabled={busy} onPress={() => changeAvatar(true)}
                            style={{ paddingVertical: 10 }}>
                            <T size={14} color={muted}>Gỡ ảnh</T>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  </View>
                  <Form gear={catalog.equipment} form={f} set={form} />
                  <T color={muted}>
                    Đổi số buổi hoặc dụng cụ sẽ tạo lại lịch chưa tập. Lịch dùng
                    giờ Việt Nam.
                  </T>
                  <B
                    disabled={busy}
                    primary
                    title="Lưu hồ sơ"
                    on={() => mutate("profile", f)}
                  />
                  <View style={card}>
                    <H>Telegram</H>
                    <T color={muted}>
                      {!u.telegramEnabled
                        ? "Chưa cấu hình BOT_TOKEN trên máy tính."
                        : u.linked
                          ? "Đã liên kết. Bật nhắc và lưu hồ sơ để nhận tin."
                          : "Mở bot và nhấn Start trong 10 phút. Chờ 10 giây rồi kéo xuống để kiểm tra."}
                    </T>
                    {u.telegramEnabled && !u.linked && (
                      <B
                        title="Liên kết Telegram"
                        on={() => telegram("link")}
                      />
                    )}
                    {u.linked && (
                      <>
                        {u.telegramEnabled && (
                          <B title="Gửi tin thử" on={() => telegram("test")} />
                        )}
                        <B title="Hủy liên kết" on={() => telegram("unlink")} />
                      </>
                    )}
                  </View>
                  <Password submit={password} />
                  {inExpoGo && (
                    <B title="Mô phỏng tin nhắn sau 15 giây" disabled={busy}
                      on={() => run(async () => {
                        await demoMessage();
                        Alert.alert("Đã hẹn thông báo", "Khóa màn hình ngay để xem thông báo thử sau 15 giây.");
                      })} />
                  )}
                  <B title="Đăng xuất" disabled={busy} on={() => run(logout)} />
                  <T color={muted} size={12}>
                    {base}
                  </T>
                </>
              )}
              {tab === 6 && u && (
                <Community
                  key={u.id + ":" + (notice?.visit || 0)}
                  u={u}
                  token={token.current}
                  onExpired={logout}
                  refreshSignal={communityRefresh}
                  initialNotice={notice}
                  online={inbox.online}
                  feedSignal={inbox.feedSignal}
                  onMessage={(person) => setInboxView({ kind: "messages", person })}
                />
              )}
              {tab === 5 && d && (
                <Player
                  draft={d}
                  set={draft}
                  busy={busy}
                  timer={timer}
                  save={() => mutate("workout-logs", d)}
                />
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      {u && !inboxView && (
        <View
          style={{
            ...row,
            gap: 0,
            paddingVertical: 9,
            borderTopWidth: 1,
            borderColor: edge,
            backgroundColor: bg,
          }}
        >
          {navigation.map((i) => {
            const name = i === 6 ? "Cộng đồng" : tabs[i];
            const Icon = i === 6 ? Users : icons[i],
              color = tab === i || (tab === 5 && !i) ? lime : muted;
            return (
              <Pressable
                key={i}
                onPress={() => go(i)}
                accessibilityRole="tab"
                accessibilityState={{ selected: color === lime }}
                style={{
                  flex: 1,
                  minHeight: 48,
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <Icon size={22} color={color} />
                <T color={color} size={10} b>
                  {name}
                </T>
              </Pressable>
            );
          })}
        </View>
      )}
    </SafeAreaView>
    </AvatarSession.Provider>
  );
}
export default function App() {
  const [light, set] = useState(false);
  useEffect(() => {
    SecureStore.getItemAsync("fitnessTheme")
      .then((v) => set(v === "day"))
      .catch(() => {});
  }, []);
  function change() {
    set(!light);
    SecureStore.setItemAsync("fitnessTheme", light ? "night" : "day").catch(
      () => {},
    );
  }
  return (
    <SafeAreaProvider>
      <Palette light={light}>
        <Main switchTheme={change} />
      </Palette>
    </SafeAreaProvider>
  );
}
