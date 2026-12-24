import React, { useState } from "react";
import { Pressable, View, ScrollView } from "react-native";
import {
  CloudRain,
  CloudSun,
  ChevronLeft,
  ChevronRight,
} from "lucide-react-native";
import { B, T, Field, H, usePalette, row, spread, wrap } from "../components/ui";
const dayLabel = (d) => d.slice(8) + "/" + d.slice(5, 7);
const names = {
  upper: "Thân trên",
  lower: "Thân dưới",
  rest: "Nghỉ",
  swim: "Bơi",
};
const status = {
  missed: "Đã dời",
  done: "Đã lưu",
  pending: "Dự kiến",
  rest: "Hồi phục",
};
export function Weather({ value, refresh }) {
  const { blue, muted } = usePalette();
  const Icon = value?.rain ? CloudRain : CloudSun;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={refresh}
      style={{ ...row, minHeight: 38 }}
    >
      <Icon size={22} color={blue} />
      <View style={{ flex: 1 }}>
        {value ? (
          <>
            <T size={14} b>
              {value.city} · {value.temp}°C ·{" "}
              {value.rain ? "Có mưa" : "Không mưa"}
            </T>
            <T color={muted} size={12}>
              {value.source} · {value.at.slice(11)} · thời tiết hiện tại
            </T>
          </>
        ) : (
          <T size={14} color={muted}>
            {value === null
              ? "Chưa có thời tiết · Chạm để thử lại"
              : "Đang tra thời tiết…"}
          </T>
        )}
      </View>
    </Pressable>
  );
}
export function Month({ u, choose }) {
  const { tones, muted, white, bg, lime, card, edge } = usePalette();
  const [sel, set] = useState(u.today);
  const start = new Date(sel.slice(0, 7) + "-01T00:00Z");
  const year = start.getUTCFullYear(),
    month = start.getUTCMonth();
  const shift = (n) =>
    new Date(Date.UTC(year, month + n, 1)).toISOString().slice(0, 10);
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
    offset = (start.getUTCDay() + 6) % 7;
  const plan = [...(u.past || []), ...u.plan],
    byDate = new Map(plan.map((x) => [x.date, x]));
  const x = byDate.get(sel),
    i = u.plan.findIndex((a) => a.date === sel);
  return (
    <View style={{ ...card, padding: 12 }}>
      <View style={spread}>
        <B
          title="‹"
          compact
          style={{ width: 44 }}
          disabled={shift(0) <= plan[0].date}
          on={() => set(shift(-1))}
        />
        <T b size={18}>
          Tháng {month + 1} / {year}
        </T>
        <B
          title="›"
          compact
          style={{ width: 44 }}
          disabled={shift(1) > plan.at(-1).date}
          on={() => set(shift(1))}
        />
      </View>
      <View style={{ flexDirection: "row" }}>
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((n) => (
          <T
            key={n}
            color={muted}
            size={12}
            style={{ flex: 1, textAlign: "center" }}
          >
            {n}
          </T>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {Array.from({ length: offset + count }, (_, k) => {
          const n = k - offset + 1,
            d = sel.slice(0, 8) + String(n).padStart(2, "0"),
            a = byDate.get(d);
          return n < 1 ? (
            <View style={{ width: "14.28%" }} key={k} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={d + " " + (names[a?.type] || "Trống")}
              key={k}
              onPress={() => set(d)}
              style={{
                width: "14.28%",
                height: 45,
                justifyContent: "center",
                alignItems: "center",
                borderRadius: 10,
                borderColor: d === u.today ? lime : "transparent",
                borderWidth: 1,
                backgroundColor: d === sel ? lime : "transparent",
                gap: 3,
              }}
            >
              <T size={15} b color={d === sel ? bg : a ? white : muted}>
                {n}
              </T>
              <View
                style={{
                  width: 14,
                  height: 4,
                  borderRadius: 3,
                  backgroundColor: !a
                    ? "transparent"
                    : d === sel
                      ? bg
                      : tones[a.type],
                }}
              />
            </Pressable>
          );
        })}
      </View>
      <View style={wrap}>
        {Object.entries(names).map(([k, v]) => (
          <T key={k} size={12} b color={tones[k]}>
            ● {v}
          </T>
        ))}
      </View>
      <T b>
        {dayLabel(sel)} ·{" "}
        {x ? names[x.type] + " · " + status[x.status] : "Chưa có lịch"}
      </T>
      {i >= 0 && <B title="Xem lịch ngày này" on={() => choose(i)} />}
    </View>
  );
}
export function Trends({ u }) {
  const { card, lime, blue, white, muted, edge } = usePalette();
  const [tab, change] = useState(0),
    [exercise, pick] = useState(null),
    [idx, mark] = useState(-1);
  const lifts = u.logs.flatMap((l) =>
    l.rows
      .filter((a) => a.sets > 0 && a.kg > 0)
      .map((a) => ({ name: a.name, v: a.kg, d: l.date })),
  );
  const keys = [...new Set(lifts.map((a) => a.name))],
    current = keys.includes(exercise) ? exercise : keys[0];
  const swims = u.logs.filter((l) => l.meters > 0);
  const values = [
    u.metrics.map((a) => ({ d: a.date, v: a.weight })),
    lifts.filter((a) => a.name === current),
    swims.map((a) => ({ d: a.date, v: a.meters })),
    swims.map((a) => ({ d: a.date, v: a.minutes })),
  ][tab]
    .slice(0, 7)
    .reverse();
  const unit = ["kg", "kg", "m", "phút"][tab],
    accent = tab < 2 ? lime : blue,
    high = Math.max(...values.map((x) => x.v), 1),
    point = values[idx] || values.at(-1);
  return (
    <View style={card}>
      <H>Biến động gần đây</H>
      <View style={{ ...wrap, gap: 6 }}>
        {["Cân nặng", "Mức tạ", "Mét bơi", "Phút bơi"].map((name, i) => (
          <B
            key={i}
            compact
            primary={tab === i}
            title={name}
            on={() => {
              mark(-1);
              change(i);
            }}
          />
        ))}
      </View>
      {tab === 1 && keys.length > 0 && (
        <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
          {keys.map((k) => (
            <B
              title={k}
              key={k}
              compact
              primary={current === k}
              on={() => {
                pick(k);
                mark(-1);
              }}
            />
          ))}
        </ScrollView>
      )}
      {point ? (
        <>
          <View style={spread}>
            <T size={28} b color={accent}>
              {point.v} {unit}
            </T>
            <T color={muted}>{dayLabel(point.d)}</T>
          </View>
          <View style={{ ...row, alignItems: "flex-end", gap: 3 }}>
            {values.map((a, i) => (
              <Pressable
                accessibilityLabel={a.d + " " + a.v + " " + unit}
                key={i}
                onPress={() => mark(i)}
                style={{ flex: 1, alignItems: "center", gap: 6 }}
              >
                <View
                  style={{
                    backgroundColor: point === a ? accent : edge,
                    height: Math.max(3, (a.v / high) * 108),
                    width: "68%",
                    maxWidth: 42,
                    borderRadius: 6,
                  }}
                />
                <T size={11} color={muted}>
                  {dayLabel(a.d)}
                </T>
              </Pressable>
            ))}
          </View>
          <T size={13} color={muted}>
            Tối đa 7 lần ghi gần nhất · Chạm cột để xem số liệu.
          </T>
        </>
      ) : (
        <T color={muted}>
          {tab === 1
            ? "Ghi mức tạ và hoàn thành ít nhất một hiệp để xem biểu đồ."
            : "Chưa có buổi bơi được lưu."}
        </T>
      )}
    </View>
  );
}
export function Password({ submit }) {
  const [show, toggle] = useState(false),
    [current, set] = useState(""),
    [next, put] = useState(""),
    [repeat, confirm] = useState("");
  const { card, muted } = usePalette();
  return (
    <View style={card}>
      <B
        title={show ? "Đóng phần mật khẩu" : "Đổi mật khẩu"}
        on={() => {
          toggle(!show);
          set("");
          put("");
          confirm("");
        }}
      />
      {show && (
        <>
          <Field
            secureTextEntry
            label="Mật khẩu hiện tại"
            value={current}
            set={set}
          />
          <Field
            secureTextEntry
            label="Mật khẩu mới · tối thiểu 8 ký tự"
            value={next}
            set={put}
          />
          <Field
            secureTextEntry
            label="Nhập lại mật khẩu mới"
            value={repeat}
            set={confirm}
          />
          {repeat !== next && <T color={muted}>Hai mật khẩu mới chưa khớp.</T>}
          <B
            primary
            title="Cập nhật mật khẩu"
            disabled={!current || next.length < 8 || next !== repeat}
            on={() =>
              submit({ current, next }, () => {
                set("");
                put("");
                confirm("");
                toggle(false);
              })
            }
          />
        </>
      )}
    </View>
  );
}
