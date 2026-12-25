import React, { useEffect, useRef, useState } from "react";
import {
  View,
  TextInput,
  Image,
  Pressable,
  Alert,
  Modal,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Heart,
  MessageCircle,
  ImagePlus,
  Video,
  Plus,
  Users,
  ArrowLeft,
  RefreshCw,
  Ellipsis,
  Play,
  Send,
  X,
  Flag,
  Check,
  Search,
} from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEvent } from "expo";
import { base } from "../services/api";
import { uploadMultipart } from "../services/community-upload";
import { T, H, B, row, spread, usePalette } from "../components/ui";
import { Avatar, timeLabel } from "../components/Social";

const MAX = 1024 * 1024;
function Sheet({ title, close, children }) {
  const { bg, edge, white } = usePalette();
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: bg }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={{
              ...spread,
              padding: 18,
              borderBottomWidth: 1,
              borderColor: edge,
            }}
          >
            <Pressable onPress={close} accessibilityLabel="Quay lại">
              <ArrowLeft color={white} size={25} />
            </Pressable>
            <H>{title}</H>
            <View style={{ width: 25 }} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 18, gap: 15 }}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
function Input({
  value,
  set,
  placeholder,
  multiline = false,
  maxLength = 1800,
  autoFocus = false,
}) {
  const { input, edge, white, muted } = usePalette();
  return (
    <TextInput
      value={value}
      onChangeText={set}
      placeholder={placeholder}
      placeholderTextColor={muted}
      multiline={multiline}
      autoFocus={autoFocus}
      maxLength={maxLength}
      style={{
        borderWidth: 1,
        borderColor: edge,
        color: white,
        backgroundColor: input,
        borderRadius: 12,
        padding: 13,
        minHeight: multiline ? 108 : 46,
        textAlignVertical: multiline ? "top" : "center",
        fontSize: 15,
      }}
    />
  );
}
function CommentBubble({ comment: c, nested = false, highlight, onReply, onRemove, children }) {
  const { card, muted, white, edge, lime } = usePalette();
  return (
    <View style={{ ...row, alignItems: "flex-start", gap: 10 }}>
      <Avatar person={c.author} size={nested ? 26 : 34} />
      <View style={{ ...card, flex: 1, padding: 12, gap: 6, borderWidth: highlight ? 1 : 0, borderColor: lime }}>
        <T b size={13}>
          {c.author.name} · {timeLabel(c.createdAt)}
        </T>
        {!!c.replyTo && <T color={muted} size={12}>Trả lời {c.replyTo.name}</T>}
        <T>{c.body}</T>
        <View style={{ ...row, gap: 18, flexWrap: "wrap", borderTopWidth: 1, borderColor: edge, paddingTop: 7 }}>
          <Pressable accessibilityRole="button" onPress={() => onReply(c)} hitSlop={6}>
            <T b color={white} size={12}>Trả lời</T>
          </Pressable>
          {c.mine && (
            <Pressable accessibilityRole="button" onPress={() => onRemove(c)} hitSlop={6}>
              <T color={muted} size={12}>Xóa</T>
            </Pressable>
          )}
        </View>
        {children}
      </View>
    </View>
  );
}
function Clip({ uri, local = false }) {
  const { muted } = usePalette();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  const { status, error } = useEvent(player, "statusChange", {
    status: player.status,
  });
  return (
    <View
      style={{
        backgroundColor: "#101315",
        borderRadius: 13,
        overflow: "hidden",
      }}
    >
      <VideoView
        player={player}
        style={{ width: "100%", aspectRatio: 16 / 10 }}
        nativeControls
        fullscreenOptions={{ enable: true }}
        contentFit="contain"
      />
      {status === "error" && (
        <T color="#fff" style={{ padding: 9 }} size={13}>
          Video không phát được. Hãy thử video MP4 (H.264).
        </T>
      )}
    </View>
  );
}
function Action({ Icon, label, color, on, fill }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={on}
      style={({ pressed }) => ({
        ...row,
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 6,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon size={21} color={color} fill={fill ? color : "none"} />
      <T size={13} color={color} b>
        {label}
      </T>
    </Pressable>
  );
}
export function Community({ u, token, onExpired, refreshSignal = 0, online, feedSignal, onMessage, initialNotice }) {
  const { bg, panel, white, muted, lime, edge, card } = usePalette();
  const [posts, setPosts] = useState([]),
    [next, setNext] = useState(null),
    [scope, setScope] = useState("all"),
    [author, setAuthor] = useState(initialNotice?.kind === "follow" ? initialNotice.actor : null),
    [focusPost, setFocusPost] = useState(initialNotice?.postId || null),
    [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(""),
    [busy, setBusy] = useState(false),
    [composer, setComposer] = useState(false),
    [caption, setCaption] = useState(""),
    [media, setMedia] = useState(null),
    [playing, setPlaying] = useState(null),
    [comments, setComments] = useState(null),
    [reply, setReply] = useState(""),
    [replyTarget, setReplyTarget] = useState(null),
    [replyDraft, setReplyDraft] = useState(""),
    [threads, setThreads] = useState({}),
    [commentRows, setCommentRows] = useState([]),
    [commentNext, setCommentNext] = useState(null),
    [people, setPeople] = useState(false),
    [members, setMembers] = useState([]),
    [query, setQuery] = useState(""),
    [report, setReport] = useState(null),
    [reason, setReason] = useState("");
  const seenFeed = useRef(feedSignal);
  const pendingNotice = useRef(initialNotice);
  const selected = focusPost && initialNotice?.commentId ? initialNotice : null;
  const liveRefresh = useRef(() => {});
  const requestId = useRef(0),
    mounted = useRef(true),
    writeLock = useRef(false),
    listRef = useRef([]),
    commentSession = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestId.current++;
    };
  }, []);
  async function req(path, body) {
    const form = body instanceof FormData,
      abort = form ? null : new AbortController(),
      timeout = abort ? setTimeout(() => abort.abort(), 20000) : null;
    try {
      const url = base + "/api/community/" + path;
      const res = form
        ? await uploadMultipart(url, token, body)
        : await fetch(url, {
            method: body === undefined ? "GET" : "POST",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: abort.signal,
          });
      const data = await res
        .json()
        .catch(() => ({ error: "Máy chủ không thể xử lý yêu cầu" }));
      if (!res.ok) {
        if (res.status === 401 && mounted.current) onExpired(token, data);
        throw Error(data.error || "Lỗi kết nối");
      }
      return data;
    } finally {
      if (timeout !== null) clearTimeout(timeout);
    }
  }
  async function refresh({ more = false, silent = false } = {}) {
    const seq = ++requestId.current;
    if (!silent) setLoading(true);
    try {
      const path =
        "feed?scope=" +
        scope +
        (author ? "&author=" + encodeURIComponent(author.id) : "") +
        (focusPost ? "&postId=" + encodeURIComponent(focusPost) : "") +
        (more && next ? "&cursor=" + encodeURIComponent(next) : "");
      const data = await req(path);
      if (seq !== requestId.current || !mounted.current) return;
      const current = listRef.current;
      const incoming = data.posts.map((p) => {
        const old = current.find((x) => x.id === p.id);
        // Keep a playing video's URL stable until the next deliberate play.
        return old && playing === p.id ? { ...p, mediaUrl: old.mediaUrl } : p;
      });
      const all = more
        ? [
            ...current,
            ...incoming.filter((p) => !current.some((x) => x.id === p.id)),
          ]
        : incoming;
      listRef.current = all;
      setPosts(all);
      setNext(data.next);
      setFailed("");
    } catch (e) {
      if (seq === requestId.current && mounted.current) setFailed(e.message);
    } finally {
      if (seq === requestId.current && mounted.current) setLoading(false);
    }
  }
  useEffect(() => {
    listRef.current = [];
    setPosts([]);
    setNext(null);
    setPlaying(null);
    refresh();
  }, [scope, author?.id, focusPost, token]);
  useEffect(() => {
    if (refreshSignal) refresh();
  }, [refreshSignal]);
  useEffect(() => {
    // Polling while the feed is open. Avoid interrupting playback, drafts, or loaded older pages.
    const interval = setInterval(() => {
      if (
        AppState.currentState === "active" &&
        !composer &&
        !comments &&
        !people &&
        !report &&
        !playing &&
        !busy &&
        listRef.current.length <= 15
      )
        refresh({ silent: true });
    }, 12000);
    return () => clearInterval(interval);
  }, [
    scope,
    author?.id,
    focusPost,
    composer,
    comments?.id,
    people,
    report?.id,
    playing,
    busy,
    token,
  ]);
  liveRefresh.current = () => {
    if (
      AppState.currentState !== "active" ||
      composer ||
      people ||
      report ||
      playing ||
      busy
    )
      return;
    if (comments) {
      // Do not discard older loaded comments or hide an inline reply draft.
      if (!replyTarget && commentRows.length <= 50) loadComments(comments, null, true);
      for (const [rootId, thread] of Object.entries(threads))
        if (thread.open && (thread.rows?.length || 0) <= 50 && !thread.loading)
          loadReplies(comments, rootId, null, false, true);
    }
    if (listRef.current.length <= 15) refresh({ silent: true });
  };
  useEffect(() => {
    if (seenFeed.current !== feedSignal) {
      seenFeed.current = feedSignal;
      liveRefresh.current();
    }
  }, [feedSignal]);
  useEffect(() => {
    const target = pendingNotice.current;
    if (!target?.commentId || focusPost !== target.postId) return;
    const post = posts.find((p) => p.id === focusPost);
    if (!post) return;
    pendingNotice.current = null;
    openComments(post);
    if (target.rootId && target.rootId !== target.commentId)
      loadReplies(post, target.rootId);
  }, [posts, focusPost]);
  async function action(fn) {
    if (writeLock.current) return;
    writeLock.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (mounted.current)
        Alert.alert(
          "Cộng đồng",
          e.message === "Aborted"
            ? "Đã hết thời gian tải. Hãy thử lại."
            : e.message,
        );
    } finally {
      writeLock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function choose(video) {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: video ? ["videos"] : ["images"],
        quality: 0.8,
        allowsEditing: false,
        videoMaxDuration: 60,
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (result.canceled) return;
      const a = result.assets[0],
        ext = (a.fileName || a.uri)
          .split(".")
          .pop()
          .toLowerCase()
          .split("?")[0];
      const type =
        a.mimeType ||
        {
          jpg: "image/jpeg",
          jpeg: "image/jpeg",
          png: "image/png",
          webp: "image/webp",
          mp4: "video/mp4",
          mov: "video/quicktime",
          m4v: "video/mp4",
        }[ext] ||
        (video ? "video/mp4" : "image/jpeg");
      if (
        ![
          "image/jpeg",
          "image/png",
          "image/webp",
          "video/mp4",
          "video/quicktime",
        ].includes(type)
      )
        return Alert.alert(
          "Định dạng chưa hỗ trợ",
          "Chọn JPEG, PNG, WebP, MP4 hoặc MOV.",
        );
      if (a.fileSize > (video ? 40 : 8) * MAX)
        return Alert.alert(
          "Tệp quá lớn",
          video ? "Video tối đa 40 MB." : "Ảnh tối đa 8 MB.",
        );
      setMedia({ ...a, mimeType: type, isVideo: type.startsWith("video/") });
    } catch (e) {
      Alert.alert("Không mở được thư viện", e.message);
    }
  }
  function publish() {
    action(async () => {
      const fd = new FormData();
      fd.append("body", caption.trim());
      if (media) {
        fd.append("media", {
          uri: media.uri,
          type: media.mimeType,
          name:
            media.fileName ||
            "fitness." +
              {
                "video/mp4": "mp4",
                "video/quicktime": "mov",
                "image/png": "png",
                "image/webp": "webp",
                "image/jpeg": "jpg",
              }[media.mimeType],
        });
      }
      await req("posts", fd);
      setCaption("");
      setMedia(null);
      setComposer(false);
      setAuthor(null);
      setScope("all");
      await refresh();
    });
  }
  async function loadComments(p, before = null, quiet = false) {
    const session = commentSession.current;
    if (!session || session.id !== p.id) return;
    const seq = ++session.seq;
    try {
      const data = await req(
        "posts/" +
          p.id +
          "/comments?threaded=1" +
          (selected ? "&focus=" + encodeURIComponent(selected.rootId) : "") +
          (before ? "&before=" + encodeURIComponent(before) : ""),
      );
      if (commentSession.current !== session || seq !== session.seq || !mounted.current) return;
      setCommentRows((old) =>
        before ? [...old, ...data.comments.filter((c) => !old.some((x) => x.id === c.id))] : data.comments,
      );
      setCommentNext(data.next);
    } catch (e) {
      if (!quiet && commentSession.current === session && mounted.current) Alert.alert("Bình luận", e.message);
    }
  }
  async function loadReplies(p, rootId, before = null, expand = true, quiet = false) {
    const session = commentSession.current;
    if (!session || session.id !== p.id) return;
    const seq = (session.threads[rootId] || 0) + 1;
    session.threads[rootId] = seq;
    setThreads((old) => ({ ...old, [rootId]: { ...old[rootId], open: expand || old[rootId]?.open, loading: true } }));
    try {
      const data = await req("posts/" + p.id + "/comments?rootId=" + encodeURIComponent(rootId) +
        (selected?.rootId === rootId ? "&focus=" + encodeURIComponent(selected.commentId) : "") +
        (before ? "&before=" + encodeURIComponent(before) : ""));
      if (commentSession.current !== session || session.threads[rootId] !== seq || !mounted.current) return;
      setThreads((old) => {
        const prior = old[rootId]?.rows || [];
        return { ...old, [rootId]: { ...old[rootId], rows: before ? [...prior, ...data.comments.filter((c) => !prior.some((x) => x.id === c.id))] : data.comments, next: data.next, loading: false } };
      });
    } catch (e) {
      if (commentSession.current !== session || session.threads[rootId] !== seq || !mounted.current) return;
      setThreads((old) => ({ ...old, [rootId]: { ...old[rootId], loading: false } }));
      if (!quiet) Alert.alert("Phản hồi", e.message);
    }
  }
  function openComments(p) {
    commentSession.current = { id: p.id, seq: 0, threads: {} };
    setComments(p);
    setReply("");
    setReplyTarget(null);
    setReplyDraft("");
    setThreads({});
    setCommentRows([]);
    setCommentNext(null);
    loadComments(p);
  }
  function closeComments() {
    commentSession.current = null;
    setComments(null);
    setReplyTarget(null);
    setReplyDraft("");
    setThreads({});
  }
  function beginReply(c) {
    if (!c.rootId) {
      Alert.alert("Cần cập nhật máy chủ", "Hãy build lại Backend Docker để sử dụng chức năng trả lời bình luận.");
      return;
    }
    const rootId = c.rootId || c.id;
    if (replyTarget?.id !== c.id) setReplyDraft("");
    setReplyTarget({ ...c, rootId });
    if (!threads[rootId]?.open) loadReplies(comments, rootId);
  }
  function publishReply() {
    const p = comments, target = replyTarget, body = replyDraft.trim();
    if (!p || !target || !body) return;
    action(async () => {
      const result = await req("posts/" + p.id + "/comments", { body, parentId: target.id });
      if (commentSession.current?.id !== p.id) return;
      setReplyTarget(null);
      setReplyDraft("");
      setCommentRows((old) => old.map((c) => c.id === result.rootId ? { ...c, replyCount: (c.replyCount || 0) + 1 } : c));
      await loadReplies(p, result.rootId || target.rootId);
      await refresh();
    });
  }
  function removeComment(c) {
    const p = comments, rootId = c.rootId || c.id;
    Alert.alert("Xóa bình luận?", "Các phản hồi của thành viên khác sẽ không bị xóa theo.", [
      { text: "Hủy", style: "cancel" },
      { text: "Xóa", style: "destructive", onPress: () => action(async () => {
        await req("comments/" + c.id + "/delete", {});
        if (commentSession.current?.id !== p.id) return;
        if (replyTarget?.id === c.id || (rootId === c.id && replyTarget?.rootId === rootId)) {
          setReplyTarget(null);
          setReplyDraft("");
        }
        if (rootId !== c.id) await loadReplies(p, rootId);
        else setThreads((old) => { const next = { ...old }; delete next[rootId]; return next; });
        await loadComments(p);
        await refresh();
      }) },
    ]);
  }
  async function findMembers(q = query) {
    try {
      const data = await req("members?q=" + encodeURIComponent(q));
      setMembers(data.members);
    } catch (e) {
      Alert.alert("Thành viên", e.message);
    }
  }
  const follow = (person, following) =>
    action(async () => {
      await req("members/" + person.id + "/follow", { follow: !following });
      if (people) await findMembers();
      await refresh();
    });
  const remove = (p) =>
    Alert.alert(
      "Xóa bài viết?",
      "Bài viết, lượt thích và bình luận sẽ bị xóa.",
      [
        { text: "Hủy", style: "cancel" },
        {
          text: "Xóa",
          style: "destructive",
          onPress: () =>
            action(async () => {
              await req("posts/" + p.id + "/delete", {});
              await refresh();
            }),
        },
      ],
    );
  const openAuthor = (person) => {
    setPeople(false);
    setFocusPost(null);
    setAuthor(person);
    setScope("all");
  };
  function startReport(person, post, account) {
    setPlaying(null);
    setReason("");
    setReport({ id: person.id, person, post, account });
  }
  function reportOptions(post) {
    Alert.alert("Báo cáo vi phạm", "Chọn nội dung cần quản trị viên xem xét.", [
      { text: "Báo cáo bài viết", onPress: () => startReport(post.author, post, false) },
      { text: "Báo cáo tài khoản", onPress: () => startReport(post.author, post, true) },
      { text: "Hủy", style: "cancel" },
    ]);
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={{ ...spread, alignItems: "flex-end" }}>
        <View style={{ flex: 1 }}>
          <T size={30} b>
            Cộng đồng
          </T>
          <T color={muted} size={13}>
            {online
              ? "● Đang kết nối trực tiếp"
              : "Chia sẻ hành trình tập luyện"}
          </T>
        </View>
        <Pressable
          onPress={() => {
            setPeople(true);
            findMembers("");
          }}
          accessibilityLabel="Tìm thành viên"
          style={{ backgroundColor: panel, padding: 13, borderRadius: 13 }}
        >
          <Users color={white} size={23} />
        </Pressable>
        <Pressable
          onPress={() => refresh()}
          accessibilityLabel="Tải lại bảng tin"
          style={{ backgroundColor: panel, padding: 13, borderRadius: 13 }}
        >
          <RefreshCw color={white} size={20} />
        </Pressable>
      </View>
      {focusPost ? (
        <B compact icon={ArrowLeft} title="Quay lại bảng tin" on={() => setFocusPost(null)} />
      ) : (
        <>
          <View
            style={{
              backgroundColor: panel,
              padding: 15,
              borderRadius: 18,
              gap: 14,
            }}
          >
            <View style={row}>
              <Avatar person={u} />
              <Pressable
                onPress={() => setComposer(true)}
                style={{
                  flex: 1,
                  borderRadius: 24,
                  borderWidth: 1,
                  borderColor: edge,
                  padding: 13,
                }}
              >
                <T size={14} color={muted}>
                  Hôm nay bạn tập thế nào?
                </T>
              </Pressable>
            </View>
            <View
              style={{
                ...spread,
                borderTopWidth: 1,
                borderColor: edge,
                paddingTop: 5,
              }}
            >
              <Action
                Icon={ImagePlus}
                label="Ảnh"
                color={lime}
                on={() => {
                  setComposer(true);
                  choose(false);
                }}
              />
              <Action
                Icon={Video}
                label="Video"
                color="#53BDE9"
                on={() => {
                  setComposer(true);
                  choose(true);
                }}
              />
              <Action
                Icon={Plus}
                label="Bài viết"
                color={muted}
                on={() => setComposer(true)}
              />
            </View>
          </View>
          <View style={{ ...row, gap: 8 }}>
            {["all", "following"].map((k, i) => (
              <Pressable
                key={k}
                onPress={() => {
                  setAuthor(null);
                  setScope(k);
                }}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 24,
                  backgroundColor: scope === k && !author ? lime : panel,
                }}
              >
                <T color={scope === k && !author ? bg : muted} size={13} b>
                  {i ? "Đang theo dõi" : "Tất cả"}
                </T>
              </Pressable>
            ))}
            {author && (
              <Pressable
                style={{ ...row, flex: 1, gap: 3 }}
                onPress={() => setAuthor(null)}
              >
                <X size={16} color={muted} />
                <T size={13} b style={{ flex: 1 }} numberOfLines={1}>
                  {author.name}
                </T>
              </Pressable>
            )}
          </View>
        </>
      )}
      {!!failed && (
        <View style={card}>
          <T color={muted}>{failed}</T>
          <B compact title="Thử lại" on={() => refresh()} />
        </View>
      )}
      {loading && !posts.length && <ActivityIndicator color={lime} />}
      {author && author.id !== u.id && (
        <View style={card}>
          <View style={row}>
            <Avatar person={author} />
            <T b style={{ flex: 1 }}>{author.name} · @{author.username}</T>
          </View>
          <View style={{ ...row, flexWrap: "wrap" }}>
            <B compact icon={Send} title="Nhắn tin" on={() => onMessage(author)} />
            <B compact icon={Flag} title="Báo cáo tài khoản" on={() => startReport(author, null, true)} />
          </View>
        </View>
      )}
      {!loading && !failed && !posts.length && (focusPost ? (
        <T color={muted}>Bài viết này không còn hiển thị.</T>
      ) : author ? (
        <T color={muted}>Thành viên này chưa có bài viết.</T>
      ) : (
        <View style={{ ...card, alignItems: "center", paddingVertical: 36 }}>
          <MessageCircle color={lime} size={35} />
          <H>Chưa có bài viết</H>
          <T color={muted} style={{ textAlign: "center" }}>
            {scope === "following"
              ? "Theo dõi thành viên để xem bài viết ở đây."
              : "Chia sẻ buổi tập đầu tiên của bạn!"}
          </T>
          <B
            compact
            primary
            title={scope === "following" ? "Tìm thành viên" : "Viết bài"}
            on={() =>
              scope === "following"
                ? (setPeople(true), findMembers(""))
                : setComposer(true)
            }
          />
        </View>
      ))}
      {posts.map((p) => (
        <View
          key={p.id}
          style={{
            backgroundColor: panel,
            borderRadius: 18,
            overflow: "hidden",
          }}
        >
          <View style={{ padding: 15, gap: 12 }}>
            <View style={row}>
              <Pressable onPress={() => openAuthor(p.author)}>
                <Avatar person={p.author} />
              </Pressable>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => openAuthor(p.author)}
              >
                <T b>{p.author.name}</T>
                <T size={12} color={muted}>
                  @{p.author.username} · {timeLabel(p.createdAt)}
                </T>
              </Pressable>
              {!p.mine && (
                <Pressable accessibilityLabel={"Nhắn tin cho " + p.author.name}
                  accessibilityRole="button" onPress={() => { setPlaying(null); onMessage(p.author); }}
                  style={{ paddingVertical: 10, paddingHorizontal: 4 }} hitSlop={4}>
                  <Send size={19} color={lime} />
                </Pressable>
              )}
              {!p.mine && (
                <Pressable
                  onPress={() => follow(p.author, p.following)}
                  accessibilityLabel={p.following ? "Bỏ theo dõi" : "Theo dõi"}
                  style={{
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: edge,
                    padding: 8,
                  }}
                >
                  <T size={12} color={lime} b>
                    {p.following ? "Đã theo dõi" : "+ Theo dõi"}
                  </T>
                </Pressable>
              )}
              <Pressable
                accessibilityLabel="Tùy chọn bài viết"
                onPress={() =>
                  p.mine ? remove(p) : reportOptions(p)
                }
              >
                <Ellipsis color={muted} size={22} />
              </Pressable>
            </View>
            {!!p.body && <T>{p.body}</T>}
          </View>
          {p.mediaType?.startsWith("image/") && (
            <Image
              source={{ uri: base + p.mediaUrl }}
              style={{
                width: "100%",
                aspectRatio: 1.2,
                backgroundColor: "#101315",
              }}
              resizeMode="contain"
            />
          )}
          {p.mediaType?.startsWith("video/") &&
            (playing === p.id ? (
              <View>
                <Clip uri={base + p.mediaUrl} />
                <B compact title="Đóng video" on={() => setPlaying(null)} />
              </View>
            ) : (
              <Pressable
                onPress={() => setPlaying(p.id)}
                style={{
                  backgroundColor: "#11181b",
                  aspectRatio: 1.8,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                }}
              >
                <View
                  style={{
                    padding: 16,
                    backgroundColor: "#DAF866",
                    borderRadius: 40,
                  }}
                >
                  <Play color="#101315" size={26} fill="#101315" />
                </View>
                <T color="#d5dfdf" size={13}>
                  Chạm để phát video
                </T>
              </Pressable>
            ))}
          <View
            style={{
              ...spread,
              paddingHorizontal: 15,
              paddingVertical: 6,
              borderTopWidth: 1,
              borderColor: edge,
            }}
          >
            <Action
              Icon={Heart}
              label={p.likes + " thích"}
              color={p.liked ? "#F06883" : muted}
              fill={p.liked}
              on={() =>
                action(async () => {
                  await req("posts/" + p.id + "/like", { like: !p.liked });
                  await refresh();
                })
              }
            />
            <Action
              Icon={MessageCircle}
              label={p.comments + " bình luận"}
              color={muted}
              on={() => openComments(p)}
            />
          </View>
        </View>
      ))}
      {!!next && (
        <B
          disabled={loading}
          title={loading ? "Đang tải…" : "Xem thêm bài viết"}
          on={() => refresh({ more: true })}
        />
      )}
      {composer && (
        <Sheet
          title="Tạo bài viết"
          close={() => {
            if (!busy) setComposer(false);
          }}
        >
          <View style={row}>
            <Avatar person={u} />
            <View>
              <T b>{u.name}</T>
              <T size={12} color={muted}>
                Hiển thị cho thành viên cộng đồng
              </T>
            </View>
          </View>
          <Input
            multiline
            value={caption}
            set={setCaption}
            placeholder="Chia sẻ buổi tập, câu hỏi hoặc thành tích…"
          />
          <T size={12} color={muted}>
            {caption.length}/1800 ký tự · Một ảnh hoặc video mỗi bài
          </T>
          {media && (
            <View style={{ gap: 8 }}>
              {media.isVideo ? (
                <Clip uri={media.uri} local />
              ) : (
                <Image
                  source={{ uri: media.uri }}
                  style={{ width: "100%", aspectRatio: 1.2, borderRadius: 12 }}
                  resizeMode="contain"
                />
              )}
              <B
                compact
                title="Gỡ tệp"
                disabled={busy}
                on={() => setMedia(null)}
              />
            </View>
          )}
          <View style={row}>
            <View style={{ flex: 1 }}>
              <B
                icon={ImagePlus}
                compact
                title="Ảnh"
                disabled={busy}
                on={() => choose(false)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <B
                icon={Video}
                compact
                title="Video"
                disabled={busy}
                on={() => choose(true)}
              />
            </View>
          </View>
          <T color={muted} size={13}>
            Ảnh tối đa 8 MB · Video MP4/MOV tối đa 40 MB. Hãy chia sẻ nội dung
            bạn có quyền sử dụng.
          </T>
          <B
            primary
            title={busy ? "Đang đăng tải…" : "Đăng bài"}
            icon={Send}
            disabled={busy || (!caption.trim() && !media)}
            on={publish}
          />
        </Sheet>
      )}
      {comments && (
        <Sheet title="Bình luận" close={closeComments}>
          <View style={{ ...card, gap: 8 }}>
            <T b>{comments.author.name}</T>
            <T>{comments.body || "Bài viết có đính kèm ảnh/video"}</T>
          </View>
          <Input
            value={reply}
            set={setReply}
            placeholder="Viết bình luận…"
            maxLength={500}
          />
          <B
            primary
            compact
            title="Gửi bình luận"
            disabled={busy || !reply.trim()}
            icon={Send}
            on={() =>
              action(async () => {
                await req("posts/" + comments.id + "/comments", {
                  body: reply,
                });
                setReply("");
                await loadComments(comments);
                await refresh();
              })
            }
          />
          {!commentRows.length && <T color={muted}>Chưa có bình luận.</T>}
          {commentRows.map((c) => {
            const thread = threads[c.id], target = replyTarget?.rootId === c.id ? replyTarget : null;
            return (
              <View key={c.id} style={{ gap: 9 }}>
                <CommentBubble comment={c} highlight={selected?.commentId === c.id} onReply={beginReply} onRemove={removeComment}>
                  {!!c.replyCount && (
                    <Pressable accessibilityRole="button" onPress={() => {
                      if (thread?.open) {
                        setThreads((old) => ({ ...old, [c.id]: { ...old[c.id], open: false } }));
                        if (target) { setReplyTarget(null); setReplyDraft(""); }
                      } else loadReplies(comments, c.id);
                    }} style={{ paddingVertical: 5 }}>
                      <T b color={muted} size={13}>{thread?.open ? "Ẩn phản hồi" : "Xem " + c.replyCount + " phản hồi"}</T>
                    </Pressable>
                  )}
                </CommentBubble>
                {(thread?.open || target) && (
                  <View style={{ marginLeft: 27, paddingLeft: 12, borderLeftWidth: 2, borderColor: edge, gap: 10 }}>
                    {thread?.next && (
                      <B compact title="Xem phản hồi cũ hơn" disabled={thread.loading} on={() => loadReplies(comments, c.id, thread.next)} />
                    )}
                    {thread?.loading && <ActivityIndicator color={muted} size="small" />}
                    {[...(thread?.rows || [])].reverse().sort((a, b) =>
                      Number(b.id === selected?.commentId) - Number(a.id === selected?.commentId)
                    ).map((child) => (
                      <CommentBubble key={child.id} comment={child} highlight={selected?.commentId === child.id}
                        nested onReply={beginReply} onRemove={removeComment} />
                    ))}
                    {target && (
                      <View style={{ ...card, gap: 9, padding: 12 }}>
                        <View style={{ ...spread, gap: 8 }}>
                          <View style={{ flex: 1 }}><T b size={13}>Trả lời {target.author.name}</T></View>
                          <Pressable accessibilityRole="button" hitSlop={7} onPress={() => { setReplyTarget(null); setReplyDraft(""); }}>
                            <T color={muted} size={13}>Hủy</T>
                          </Pressable>
                        </View>
                        <Input key={target.id} autoFocus value={replyDraft} set={setReplyDraft} placeholder="Viết phản hồi..." maxLength={500} />
                        <B primary compact icon={Send} title="Gửi phản hồi" disabled={busy || !replyDraft.trim()} on={publishReply} />
                      </View>
                    )}
                  </View>
                )}
              </View>
            );
          })}
          {!!commentNext && (
            <B
              compact
              title="Bình luận cũ hơn"
              on={() => loadComments(comments, commentNext)}
            />
          )}
        </Sheet>
      )}
      {people && (
        <Sheet title="Thành viên" close={() => setPeople(false)}>
          <Input
            value={query}
            set={setQuery}
            maxLength={80}
            placeholder="Tìm tên hoặc tài khoản"
          />
          <B compact icon={Search} title="Tìm kiếm" on={() => findMembers()} />
          {!members.length && (
            <T color={muted}>Không tìm thấy thành viên phù hợp.</T>
          )}
          {members.map((m) => (
            <View key={m.id} style={row}>
              <Avatar person={m} />
              <Pressable style={{ flex: 1 }} onPress={() => openAuthor(m)}>
                <T b>{m.name}</T>
                <T size={13} color={muted}>
                  @{m.username}
                </T>
              </Pressable>
              <Pressable accessibilityLabel={"Nhắn tin cho " + m.name}
                accessibilityRole="button" onPress={() => { setPlaying(null); setPeople(false); onMessage(m); }}
                style={{ padding: 10 }}>
                <Send size={20} color={lime} />
              </Pressable>
              <B
                compact
                title={m.following ? "Bỏ theo dõi" : "Theo dõi"}
                disabled={busy}
                on={() => follow(m, m.following)}
              />
            </View>
          ))}
        </Sheet>
      )}
      {report && (
        <Sheet title={report.account ? "Báo cáo tài khoản" : "Báo cáo bài viết"} close={() => setReport(null)}>
          <T b>{report.person.name} · @{report.person.username}</T>
          {report.account && report.post && (
            <View style={card}>
              <T b size={13}>Bài viết đính kèm</T>
              <T numberOfLines={3}>{report.post.body || "Bài viết có ảnh hoặc video"}</T>
            </View>
          )}
          <T color={muted}>
            {report.account
              ? "Mô tả hành vi có dấu hiệu vi phạm tiêu chuẩn cộng đồng để quản trị viên xem xét. Thành viên này sẽ không thấy tên bạn."
              : "Nội dung báo cáo được gửi đến quản trị viên để xem xét."}
          </T>
          <Input
            multiline
            value={reason}
            set={setReason}
            placeholder={report.account ? "Ví dụ: Gửi quảng cáo liên tục, quấy rối…" : "Lý do báo cáo"}
            maxLength={240}
          />
          <T size={12} color={muted} style={{ textAlign: "right" }}>{reason.length}/240</T>
          <B
            primary
            disabled={busy || !reason.trim()}
            title="Gửi báo cáo"
            icon={Flag}
            on={() =>
              action(async () => {
                if (report.account)
                  await req("members/" + report.person.id + "/report", { reason, postId: report.post?.id });
                else await req("posts/" + report.post.id + "/report", { reason });
                setReport(null);
                Alert.alert("Đã gửi báo cáo", "Quản trị viên sẽ xem xét nội dung bạn cung cấp.");
              })
            }
          />
        </Sheet>
      )}
    </View>
  );
}
