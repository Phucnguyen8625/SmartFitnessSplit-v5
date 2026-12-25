import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, AppState, BackHandler, FlatList, KeyboardAvoidingView,
  Platform, Pressable, TextInput, View,
} from "react-native";
import {
  ArrowLeft, Bell, CheckCheck, Heart, MessageCircle, MessageCircleReply,
  Search, Send, SquarePen, UserPlus, CalendarDays,
} from "lucide-react-native";
import { B, T, row, spread, usePalette } from "../components/ui";
import { Avatar, timeLabel } from "../components/Social";

const formatTime = (iso) => new Date(iso).toLocaleTimeString("vi-VN", {
  hour: "2-digit", minute: "2-digit", hour12: false,
});
const events = {
  like: [Heart, "đã thích bài viết của bạn."],
  comment: [MessageCircle, "đã bình luận về bài viết của bạn."],
  reply: [MessageCircleReply, "đã trả lời bình luận của bạn."],
  follow: [UserPlus, "đã theo dõi bạn."],
};

function Badge({ count, floating = false }) {
  const { lime, bg } = usePalette();
  if (!count) return null;
  return (
    <View style={{ backgroundColor: lime, borderRadius: 12, minWidth: 20,
      paddingHorizontal: 5, height: 20, justifyContent: "center", alignItems: "center",
      ...(floating ? { position: "absolute", top: 0, right: -2, borderWidth: 1, borderColor: bg } : {}) }}>
      <T b color={bg} size={11}>{count > 99 ? "99+" : count}</T>
    </View>
  );
}

export function InboxButtons({ counts, open }) {
  const { white } = usePalette();
  return (
    <View style={{ ...row, gap: 2 }}>
      {[[MessageCircle, "Tin nhắn", "messages"], [Bell, "Thông báo", "notifications"]].map(
        ([Icon, name, kind]) => (
          <Pressable key={kind} accessibilityRole="button"
            accessibilityLabel={name + (counts[kind] ? ", " + counts[kind] + " chưa đọc" : "")}
            onPress={() => open({ kind })}
            style={{ width: 42, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon size={23} color={white} />
            <Badge count={counts[kind]} floating />
          </Pressable>
        )
      )}
    </View>
  );
}

// Announce a new arrival in the space normally occupied by the wordmark.
// The first sync, leaving a chat, and a running timer must not trigger a banner.
export function InboxHeadline({ counts, open, children }) {
  const { lime } = usePalette();
  const previous = useRef(counts);
  const [arrival, setArrival] = useState(null);
  useEffect(() => {
    const old = previous.current;
    previous.current = counts;
    if (!counts) setArrival(null);
    if (!old || !counts || AppState.currentState !== "active") return;
    if (counts.messages > old.messages) setArrival({ kind: "messages" });
    else if (counts.notifications > old.notifications) setArrival({ kind: "notifications" });
  }, [counts]);
  useEffect(() => {
    if (!arrival) return;
    const timer = setTimeout(() => setArrival(null), 4500);
    return () => clearTimeout(timer);
  }, [arrival]);
  if (!arrival || !counts?.[arrival.kind]) return children;
  return (
    <Pressable accessibilityRole="button" onPress={() => open(arrival)} style={{ flex: 1, paddingVertical: 8 }}>
      <T b color={lime} size={14} numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion="polite">
        {arrival.kind === "messages" ? "Tin nhắn mới" : "Thông báo mới"}
      </T>
    </Pressable>
  );
}

function Header({ back, title, person, children }) {
  const { white, muted, edge } = usePalette();
  return (
    <View style={{ ...row, paddingHorizontal: 14, minHeight: 66, borderBottomWidth: 1, borderColor: edge }}>
      <Pressable onPress={back} hitSlop={8} accessibilityLabel="Quay lại" accessibilityRole="button"
        style={{ paddingVertical: 12, paddingRight: 5 }}>
        <ArrowLeft color={white} size={24} />
      </Pressable>
      {person && <Avatar person={person} size={38} />}
      <View style={{ flex: 1 }}>
        <T b numberOfLines={1} size={person ? 17 : 23}>{title}</T>
        {person && <T color={muted} size={12} numberOfLines={1}>@{person.username}</T>}
      </View>
      {children}
    </View>
  );
}

function Empty({ icon: Icon, title, description }) {
  const { muted, lime } = usePalette();
  return (
    <View style={{ paddingVertical: 44, paddingHorizontal: 25, gap: 10, alignItems: "center" }}>
      <Icon color={lime} size={34} />
      <T size={17} b>{title}</T>
      {!!description && <T color={muted} style={{ textAlign: "center" }}>{description}</T>}
    </View>
  );
}

function Failure({ message, retry }) {
  const { panel } = usePalette();
  if (!message) return null;
  return (
    <Pressable onPress={retry} style={{ backgroundColor: panel, padding: 14 }}>
      <T size={13}>{message} · Chạm để thử lại</T>
    </Pressable>
  );
}

// Newest first. Refresh the visible window without losing older history or
// replacing newer data with the result of an earlier, slower request.
function usePages(inbox, path) {
  const { request, signal } = inbox;
  const publicChange = path === "notifications" ? inbox.feedSignal : 0;
  const chat = path.startsWith("messages/");
  const [items, setItems] = useState([]);
  const [readThrough, setReadThrough] = useState(null);
  const [peer, setPeer] = useState(null);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const seq = useRef(0), depth = useRef(1), previousHead = useRef(null);
  const load = useCallback(async (before = null, quiet = false) => {
    const id = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      let cursor = before;
      const incoming = [];
      const pages = before || chat ? 1 : depth.current;
      for (let i = 0; i < pages; i++) {
        const data = await request(path + (cursor ? "?before=" + encodeURIComponent(cursor) : ""));
        if (id !== seq.current) return;
        if (chat && !before) {
          setReadThrough(data.readThrough);
          setPeer(data.person);
        }
        incoming.push(...data.items);
        cursor = data.next;
        if (!cursor) break;
      }
      // Messages don't move or disappear. Keep older pages when the newest
      // batch overlaps, and reset the cursor if we missed a full page offline.
      const overlap = chat && !before && incoming.some((m) => m.id === previousHead.current);
      if (!before) previousHead.current = incoming[0]?.id;
      if (before && !chat) depth.current++;
      setItems((old) => {
        if (overlap) {
          const index = old.findIndex((m) => m.id === incoming[incoming.length - 1].id);
          if (index >= 0) return [...incoming, ...old.slice(index + 1)];
        }
        if (!before) return incoming;
        return [...new Map([...old, ...incoming].map((item) => [item.id, item])).values()];
      });
      if (!overlap) setNext(cursor);
      setError("");
    } catch (e) {
      if (id === seq.current) {
        if (e.status === 404 && chat) {
          setItems([]);
          setReadThrough(null);
          setNext(null);
          previousHead.current = null;
        }
        setError(e.message);
      }
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [path, request, chat]);
  useEffect(() => {
    load(null, true);
    return () => { seq.current++; };
  }, [signal, publicChange, load]);
  return { items, setItems, peer, readThrough, loading, error, reload: () => load(), footer: next ? (
    <B compact disabled={loading} title={loading ? "Đang tải…" : "Xem thêm"}
      on={() => load(next)} style={{ margin: 12 }} />
  ) : null };
}

function Conversations({ inbox, back, startChat }) {
  const { muted, panel, edge, white, lime } = usePalette();
  const list = usePages(inbox, "messages");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);
  const [results, setResults] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const input = useRef(null);
  useEffect(() => {
    if (!search) return;
    let active = true;
    setLoading(true);
    setError("");
    setResults([]);
    const timer = setTimeout(async () => {
      try {
        const data = await inbox.request("members?q=" + encodeURIComponent(query.trim().replace(/^@/, "")));
        if (active) setResults(data.members);
      } catch (e) {
        if (active) setError(e.message);
      } finally { if (active) setLoading(false); }
    }, 230);
    return () => { active = false; clearTimeout(timer); };
  }, [search, query, inbox.request, retry]);
  const searching = () => { setSearch(true); input.current?.focus(); };
  const cancel = () => { setSearch(false); setQuery(""); input.current?.blur(); };
  const busy = search ? loading : list.loading;
  return (
    <>
      <Header title={search ? "Tin nhắn mới" : "Tin nhắn"} back={search ? cancel : back}>
        {!search && <Pressable accessibilityLabel="Soạn tin nhắn mới" onPress={searching} hitSlop={10}>
          <SquarePen color={lime} size={23} />
        </Pressable>}
      </Header>
      <View style={{ ...row, backgroundColor: panel, margin: 16, paddingHorizontal: 14, borderRadius: 15 }}>
        <Search color={muted} size={18} />
        <TextInput ref={input} placeholder="Tìm tên hoặc tài khoản" placeholderTextColor={muted}
          value={query} onChangeText={setQuery} onFocus={() => setSearch(true)}
          autoCapitalize="none" autoCorrect={false} maxLength={80} clearButtonMode="while-editing"
          style={{ flex: 1, minHeight: 46, color: white, fontSize: 15 }} />
        {search && <Pressable hitSlop={7} onPress={cancel}><T b size={13} color={lime}>Hủy</T></Pressable>}
      </View>
      <Failure message={search ? error : list.error} retry={search ? () => setRetry((n) => n + 1) : list.reload} />
      <FlatList key={search ? "members" : "inbox"} data={search ? results : list.items}
        keyboardShouldPersistTaps="handled" keyExtractor={(item) => item.id}
        onRefresh={search ? undefined : list.reload} refreshing={!search && list.loading}
        ListEmptyComponent={busy ? <ActivityIndicator color={lime} /> : search ?
          <Empty icon={Search} title="Không tìm thấy thành viên" /> :
          <Empty icon={MessageCircle} title="Chưa có cuộc trò chuyện" description="Tìm một thành viên ở trên để bắt đầu nhắn tin." />}
        ListFooterComponent={search ? null : list.footer}
        renderItem={({ item }) => {
          const person = search ? item : item.person;
          return (
            <Pressable onPress={() => startChat(person)} style={({ pressed }) => ({
              ...row, paddingHorizontal: 18, paddingVertical: 13, gap: 13,
              borderBottomColor: edge, borderBottomWidth: 0.5, opacity: pressed ? 0.6 : 1,
            })}>
              <Avatar person={person} size={48} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={spread}>
                  <T b numberOfLines={1} style={{ flex: 1 }} size={16}>{person.name}</T>
                  {!search && <T color={item.unread ? lime : muted} size={12}>{timeLabel(item.last.createdAt)}</T>}
                </View>
                <View style={row}>
                  <T style={{ flex: 1 }} b={!!item.unread} numberOfLines={1} size={14}
                    color={item.unread ? white : muted}>
                    {search ? "@" + person.username : (item.last.mine ? "Bạn: " : "") + item.last.body}
                  </T>
                  <Badge count={item.unread} />
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </>
  );
}

function Chat({ inbox, person, back }) {
  const { white, muted, edge, bg, lime, panel } = usePalette();
  const path = "messages/" + encodeURIComponent(person.id);
  const history = usePages(inbox, path);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const pending = useRef(false), list = useRef(null), mounted = useRef(false);
  const { readThrough } = history;
  const acknowledged = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!readThrough || acknowledged.current === readThrough || AppState.currentState !== "active") return;
    acknowledged.current = readThrough;
    inbox.request(path + "/read", { through: readThrough }).then(inbox.refresh).catch(() => {
      if (acknowledged.current === readThrough) acknowledged.current = null;
    });
  }, [readThrough, history.items, path, inbox.request, inbox.refresh]);
  async function send() {
    if (!draft.trim() || pending.current) return;
    pending.current = true;
    setSending(true);
    try {
      const message = await inbox.request(path, { body: draft.trim() });
      if (!mounted.current) return;
      setDraft("");
      history.setItems((old) => [message, ...old.filter((x) => x.id !== message.id)]);
      list.current?.scrollToOffset({ offset: 0, animated: true });
    } catch (e) {
      if (mounted.current) Alert.alert("Chưa gửi được tin nhắn", e.message);
    } finally {
      pending.current = false;
      if (mounted.current) setSending(false);
    }
  }
  return (
    <>
      <Header title={history.peer?.name || person.name} person={history.peer || person} back={back} />
      <Failure message={history.error} retry={history.reload} />
      {!history.items.length ? (
        <View style={{ flex: 1, justifyContent: "center" }}>
          {history.loading ? <ActivityIndicator color={lime} /> :
            !history.error && <Empty icon={MessageCircle} title="Bắt đầu cuộc trò chuyện" />}
        </View>
      ) : (
        <FlatList ref={list} inverted data={history.items} keyExtractor={(item) => item.id}
          keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
          ListFooterComponent={history.footer}
          renderItem={({ item, index }) => {
            const older = history.items[index + 1];
            const day = new Date(item.createdAt).toLocaleDateString("vi-VN");
            const newDay = !older || day !== new Date(older.createdAt).toLocaleDateString("vi-VN");
            return (
              <View>
                {newDay && <T color={muted} size={12} style={{ textAlign: "center", marginVertical: 12 }}>{day}</T>}
                <View style={{ alignSelf: item.mine ? "flex-end" : "flex-start", maxWidth: "84%",
                  backgroundColor: item.mine ? lime : panel, paddingVertical: 9, paddingHorizontal: 14,
                  borderRadius: 19, borderBottomRightRadius: item.mine ? 5 : 19,
                  borderBottomLeftRadius: item.mine ? 19 : 5, marginBottom: 6 }}>
                  <T color={item.mine ? bg : white} size={16} selectable>{item.body}</T>
                  <View style={{ ...row, gap: 5, alignSelf: "flex-end", marginTop: 3 }}>
                    <T color={item.mine ? bg : muted} size={11} style={{ opacity: 0.8 }}>
                      {formatTime(item.createdAt)}{item.mine && index === 0 ? item.read ? " · Đã xem" : " · Đã gửi" : ""}
                    </T>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
      <View style={{ ...row, borderTopColor: edge, borderTopWidth: 1, padding: 12 }}>
        <TextInput multiline maxLength={2000} placeholder="Nhập tin nhắn…" placeholderTextColor={muted}
          editable={!sending} value={draft} onChangeText={setDraft} style={{ flex: 1, minHeight: 46,
            maxHeight: 125, fontSize: 16, color: white, paddingTop: 12, paddingBottom: 10,
            paddingHorizontal: 16, backgroundColor: panel, borderRadius: 22 }} />
        <Pressable accessibilityLabel="Gửi tin nhắn" accessibilityRole="button" disabled={sending || !draft.trim()}
          onPress={send} style={{ borderRadius: 24, backgroundColor: lime, height: 46, width: 46,
            alignItems: "center", justifyContent: "center", opacity: draft.trim() ? 1 : 0.45 }}>
          {sending ? <ActivityIndicator color={bg} /> : <Send size={21} color={bg} />}
        </Pressable>
      </View>
    </>
  );
}

function Alerts({ inbox, notes, back, visit, showMessages }) {
  const { lime, muted, edge, panel, bg, white, blue } = usePalette();
  const [workouts, setWorkouts] = useState(false);
  const list = usePages(inbox, "notifications");
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function mark(item) {
    if (saving) return;
    setSaving(true);
    try {
      if (!item?.read) {
        await inbox.request("notifications/read", item ? { id: item.id } : { all: true });
        list.setItems((old) => old.map((x) => !item || x.id === item.id ? { ...x, read: true } : x));
        inbox.refresh();
      }
      if (mounted.current && item) visit(item);
    } catch (e) { if (mounted.current) Alert.alert("Thông báo", e.message); }
    finally { setSaving(false); }
  }
  return (
    <>
      <Header title="Thông báo" back={back}>
        {!workouts && inbox.counts.notifications > 0 && (
          <Pressable onPress={() => mark(null)} disabled={saving} accessibilityLabel="Đánh dấu tất cả đã đọc"
            style={{ ...row, gap: 5, paddingVertical: 10 }}>
            <CheckCheck color={lime} size={17} /><T color={lime} size={12} b>Đọc tất cả</T>
          </Pressable>
        )}
      </Header>
      <View style={{ ...row, padding: 16 }}>
        {["Cộng đồng", "Lịch tập"].map((text, i) => (
          <Pressable key={text} onPress={() => setWorkouts(!!i)} accessibilityRole="tab"
            accessibilityState={{ selected: workouts === !!i }}
            style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24,
              backgroundColor: workouts === !!i ? lime : panel }}>
            <T b size={14} color={workouts === !!i ? bg : white}>{text}</T>
          </Pressable>
        ))}
      </View>
      {workouts ? (
        <FlatList key="schedule" data={notes} keyExtractor={(n, index) => n.date + "-" + index}
          ListEmptyComponent={<Empty icon={CalendarDays} title="Chưa có thông báo lịch tập" />}
          renderItem={({ item }) => (
            <View style={{ ...row, marginHorizontal: 18, paddingVertical: 15, borderBottomColor: edge, borderBottomWidth: 0.5 }}>
              <CalendarDays color={lime} size={21} />
              <View style={{ flex: 1, gap: 5 }}>
                <T>{item.text}</T><T size={12} color={muted}>{item.date.split("-").reverse().join("/")}</T>
              </View>
            </View>
          )} />
      ) : (
        <>
          <Failure message={list.error} retry={list.reload} />
          {inbox.counts.messages > 0 && <B compact icon={MessageCircle} style={{ marginHorizontal: 16, marginBottom: 8 }}
            title={inbox.counts.messages + " tin nhắn chưa đọc"} on={showMessages} />}
          <FlatList data={list.items} keyExtractor={(item) => item.id} refreshing={list.loading} onRefresh={list.reload}
            ListFooterComponent={list.footer}
            ListEmptyComponent={list.loading ? <ActivityIndicator color={lime} /> :
              <Empty icon={Bell} title="Chưa có thông báo cộng đồng" />}
            renderItem={({ item }) => {
              const [Icon, text] = events[item.kind] || [Bell, "đã tương tác với bạn."];
              return (
                <Pressable onPress={() => mark(item)} disabled={saving}
                  style={{ ...row, paddingVertical: 15, paddingHorizontal: 18, gap: 13,
                    backgroundColor: item.read ? bg : panel, borderBottomWidth: 0.5, borderBottomColor: edge }}>
                  <View>
                    <Avatar person={item.actor} size={44} />
                    <View style={{ position: "absolute", bottom: -4, right: -4, backgroundColor: bg, padding: 4, borderRadius: 16 }}>
                      <Icon size={15} color={item.kind === "like" ? "#ED6584" : blue} />
                    </View>
                  </View>
                  <View style={{ flex: 1, gap: 5 }}>
                    <T><T b>{item.actor.name}</T> {text}</T>
                    {!!item.preview && <T color={muted} numberOfLines={2} size={14}>{item.preview}</T>}
                    <T size={12} color={item.read ? muted : lime}>{timeLabel(item.createdAt)}</T>
                  </View>
                  {!item.read && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: lime }} />}
                </Pressable>
              );
            }}
          />
        </>
      )}
    </>
  );
}

export function Inbox({ initial, inbox, notes, close, visit }) {
  const { bg } = usePalette();
  const [person, setPerson] = useState(initial.person);
  const [kind, setKind] = useState(initial.kind);
  function back() {
    if (person && !initial.person) setPerson(null);
    else if (kind === "messages" && initial.kind === "notifications") setKind("notifications");
    else close();
  }
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { back(); return true; });
    return () => sub.remove();
  }, [kind, person]);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: bg }}>
      {person ? <Chat key={person.id} inbox={inbox} person={person} back={back} />
        : kind === "messages" ? <Conversations inbox={inbox} back={back} startChat={setPerson} />
        : <Alerts inbox={inbox} notes={notes} back={back} visit={visit} showMessages={() => setKind("messages")} />}
    </KeyboardAvoidingView>
  );
}
