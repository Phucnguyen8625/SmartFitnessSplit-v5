import { usePalette } from "./ui";
import React, { useState, useEffect } from "react";
import { View, Vibration } from "react-native";
import { useAudioPlayer } from "expo-audio";
import { useKeepAwake } from "expo-keep-awake";
import { T, B, card, row, spread, lime, blue, muted } from "./ui";
export function Awake() {
  useKeepAwake();
  return null;
}
export function useTimer() {
  const player = useAudioPlayer(require("../../assets/bell.wav"));
  const [duration, setDuration] = useState(90),
    [offset, setOffset] = useState(0),
    [start, setStart] = useState(0),
    [now, tick] = useState(Date.now);
  const elapsed = offset + (start ? Math.max(0, now - start) : 0);
  const value = duration
    ? Math.max(0, Math.ceil(duration - elapsed / 1000))
    : Math.floor(elapsed / 1000);
  const finished = duration > 0 && !value;
  useEffect(() => {
    if (start) {
      const id = setInterval(() => tick(Date.now()), 200);
      return () => clearInterval(id);
    }
  }, [start]);
  useEffect(() => {
    if (start && finished) {
      setOffset(duration * 1000);
      setStart(0);
      Vibration.vibrate(450);
      player
        .seekTo(0)
        .then(() => player.play())
        .catch(() => {});
    }
  }, [start, finished]);
  function reset(seconds = duration, run = false) {
    setDuration(seconds);
    setOffset(0);
    const t = Date.now();
    tick(t);
    setStart(run ? t : 0);
  }
  function toggle() {
    if (start) {
      setOffset(offset + Date.now() - start);
      setStart(0);
    } else if (finished) reset(duration, true);
    else {
      const t = Date.now();
      tick(t);
      setStart(t);
    }
  }
  return {
    fraction: duration
      ? Math.max(0, 1 - elapsed / (1000 * duration))
      : (elapsed % 60000) / 60000,
    duration,
    reset,
    toggle,
    running: !!start,
    finished,
    label: [Math.floor(value / 60), value % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":"),
  };
}
import { Dial } from "./Art";
import { Play, Pause, RotateCcw } from "lucide-react-native";
export function Timer({ timer: t, mini }) {
  const { card, lime, blue, muted } = usePalette();
  const color = t.duration ? lime : blue,
    label = t.finished
      ? "Đã hết giờ nghỉ"
      : t.duration
        ? "Nghỉ giữa hiệp"
        : "Bấm giờ tự do";
  return (
    <View style={mini ? card : { gap: 22 }}>
      {mini ? (
        <View style={spread}>
          <T b color={color}>
            {label}
          </T>
          <T b size={30} style={{ fontVariant: ["tabular-nums"] }}>
            {t.label}
          </T>
        </View>
      ) : (
        <>
          <View style={row}>
            {["Đếm ngược", "Bấm giờ"].map((name, i) => (
              <B
                key={i}
                compact
                style={{ flex: 1 }}
                primary={i === 0 ? !!t.duration : !t.duration}
                title={name}
                on={() => {
                  if (!!t.duration === !!i) t.reset(i ? 0 : 90);
                }}
              />
            ))}
          </View>
          <View
            style={{
              width: "92%",
              maxWidth: 325,
              aspectRatio: 1,
              alignSelf: "center",
              alignItems: "center",
              justifyContent: "center",
              marginVertical: 8,
            }}
          >
            <View
              style={{ position: "absolute", width: "100%", height: "100%" }}
            >
              <Dial fraction={t.fraction} color={color} />
            </View>
            <T size={13} color={color} b>
              {label}
            </T>
            <T
              b
              size={60}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontVariant: ["tabular-nums"],
                maxWidth: "78%",
                letterSpacing: -2.5,
              }}
            >
              {t.label}
            </T>
            <T size={13} color={muted}>
              phút : giây
            </T>
          </View>
          {!!t.duration && (
            <View style={row}>
              {[60, 90, 120].map((n) => (
                <B
                  compact
                  key={n}
                  title={n + "s"}
                  style={{
                    flex: 1,
                    borderWidth: 1,
                    borderColor: t.duration === n ? lime : "transparent",
                  }}
                  on={() => t.reset(n)}
                />
              ))}
            </View>
          )}
        </>
      )}
      <View style={row}>
        <B
          style={{ flex: 1, paddingHorizontal: 8 }}
          primary
          icon={t.running ? Pause : Play}
          title={t.running ? "Tạm dừng" : t.finished ? "Lặp lại" : "Bắt đầu"}
          on={t.toggle}
        />
        <B
          title="Đặt lại"
          style={{ paddingHorizontal: 12 }}
          icon={RotateCcw}
          on={() => t.reset()}
        />
      </View>
    </View>
  );
}
