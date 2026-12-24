import { Month, Trends, Weather } from "./Insights";
import { usePalette } from "../components/ui";
import React, { useState } from "react";
import { View, Pressable, Linking, Alert } from "react-native";
import {
  Dumbbell,
  Waves,
  Moon,
  Check,
  Play,
  ChevronRight,
  ChevronLeft,
  Plus,
} from "lucide-react-native";
import {
  T,
  H,
  B,
  Field,
  row,
  spread,
  wrap,
  card,
  muted,
  white,
  bg,
  lime,
  blue,
  panel,
  small,
} from "../components/ui";
import { Technique } from "../components/Technique";
import { Timer } from "../components/Timer";
const date = (d) => d.slice(8) + "/" + d.slice(5, 7);
const weekday = (d) =>
  ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][new Date(d).getUTCDay()];
const colors = { upper: lime, lower: "#FFC585", swim: blue, rest: "#C2B4FF" };
const icons = { upper: Dumbbell, lower: Dumbbell, swim: Waves, rest: Moon };
const status = {
  pending: "Sắp tới",
  done: "Đã ghi nhận",
  missed: "Đã dời lịch",
  rest: "Hồi phục",
};
import { Print } from "../components/Art";
import {
  Clock3,
  CalendarClock,
  ArrowUpRight,
  ChevronDown,
} from "lucide-react-native";
import { useWindowDimensions, ScrollView } from "react-native";
const rule = { borderBottomColor: "#303638", borderBottomWidth: 1 };
export function Exercise({ e, children, index }) {
  const [show, toggle] = useState(false);
  const { tones: colors, muted, blue, card, edge } = usePalette();
  const Icon = icons[e.type],
    color = colors[e.type];
  return (
    <View
      style={
        children
          ? { ...card, padding: 14 }
          : { ...rule, paddingVertical: 15, gap: 10 }
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: show }}
        onPress={() => toggle(!show)}
        style={({ pressed }) => ({
          ...row,
          gap: 13,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        {index != null ? (
          <T size={19} color={muted} b>
            {String(index + 1).padStart(2, "0")}
          </T>
        ) : (
          <Icon size={24} color={color} />
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <T size={17} b>
            {e.name}
          </T>
          <T size={13} color={muted}>
            {e.group} · {e.gear.join(" + ") || "Không dụng cụ"}
          </T>
          {(show || children || index != null) && (
            <T size={13} color={color}>
              {e.sets} hiệp × {e.reps}
              {e.type === "swim" ? " m" : " lần"}
              {e.kg ? " · " + e.kg + " kg" : ""} · Nghỉ {e.rest}s
            </T>
          )}
        </View>
        <ChevronDown
          color={muted}
          size={18}
          style={{ transform: [{ rotate: show ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {show && (
        <>
          <Technique e={e} />
          <T>{e.guide}</T>
        </>
      )}
      {children}
    </View>
  );
}
export function Library({ catalog }) {
  const { muted } = usePalette();
  const [q, set] = useState(""),
    [type, filter] = useState("all");
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  const results = catalog.exercises.filter(
    (x) =>
      (type === "all" || x.type === type) &&
      norm([x.name, x.group, ...x.gear].join(" ")).includes(norm(q.trim())),
  );
  return (
    <>
      <Field
        label="Tìm theo tên, nhóm cơ hoặc dụng cụ"
        value={q}
        set={set}
        placeholder="Ví dụ: lưng, tạ đơn…"
        clearButtonMode="while-editing"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {Object.entries({
          all: "Tất cả",
          upper: "Thân trên",
          lower: "Thân dưới",
          swim: "Bơi",
        }).map(([key, title]) => (
          <B
            key={key}
            compact
            title={title}
            on={() => filter(key)}
            primary={type === key}
          />
        ))}
      </ScrollView>
      <View>
        <T color={muted} size={14}>
          {results.length
            ? results.length + " bài tập"
            : "Không có bài phù hợp."}
        </T>
        {results.map((e) => (
          <Exercise key={e.id} e={e} />
        ))}
        {!results.length && (
          <B
            title="Xóa bộ lọc"
            on={() => {
              filter("all");
              set("");
            }}
          />
        )}
      </View>
    </>
  );
}
export function Home({ u, open, skip, tips, draft, weather, refreshWeather }) {
  const { panel, muted, white, lime, blue, card, edge, tones } = usePalette();
  const [month, showMonth] = useState(false);

  const [i, select] = useState(0);
  const start = Math.floor(i / 7) * 7,
    x = u.plan[i],
    color = colors[x.type],
    active = !i && x.status === "pending",
    rest = x.type === "rest";
  const count = u.logs.filter(
    (l) => new Date(u.today) - new Date(l.date) < 7 * 86400000,
  ).length;
  const { width } = useWindowDimensions();
  return (
    <>
      <View style={spread}>
        <View style={{ flex: 1 }}>
          <T color={muted} numberOfLines={1}>
            Chào {u.name.trim().split(/\s+/).pop()},
          </T>
          <T size={31} b>
            {i === 0 ? "Hôm nay" : i === 1 ? "Ngày mai" : weekday(x.date)}{" "}
            <T size={22} color={muted}>
              {date(x.date)}
            </T>
          </T>
        </View>
      </View>
      <View style={spread}>
        <View style={{ flex: 1 }}>
          <Weather value={weather} refresh={refreshWeather} />
        </View>
        <B
          compact
          title={month ? "Thu gọn" : "Lịch tháng"}
          on={() => showMonth(!month)}
        />
      </View>
      {month && (
        <Month
          u={u}
          choose={(k) => {
            select(k);
            showMonth(false);
          }}
        />
      )}
      <View style={{ ...row, gap: 2 }}>
        {u.plan.slice(start, start + 7).map((p, k) => (
          <Pressable
            key={p.date}
            accessibilityRole="button"
            accessibilityLabel={date(p.date) + " " + p.title}
            accessibilityState={{ selected: p === x }}
            onPress={() => select(start + k)}
            style={{
              flex: 1,
              gap: 5,
              alignItems: "center",
              paddingVertical: 10,
              backgroundColor: p === x ? panel : "transparent",
              borderRadius: 13,
            }}
          >
            <T color={p === x ? white : muted} size={12}>
              {weekday(p.date)}
            </T>
            <T size={18} b>
              {p.date.slice(8)}
            </T>
            <View
              style={{
                height: 4,
                width: p === x ? 17 : 5,
                borderRadius: 2,
                backgroundColor: tones[p.type],
              }}
            />
          </Pressable>
        ))}
      </View>
      <View
        style={{
          borderRadius: 20,
          backgroundColor: color,
          padding: 18,
          gap: 13,
        }}
      >
        <View style={{ ...row, minHeight: 116, gap: 0 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <T style={small} color={bg}>
              {rest
                ? "PHỤC HỒI"
                : x.status === "pending"
                  ? x.type === "swim"
                    ? "HỒ BƠI"
                    : "TẠI NHÀ"
                  : status[x.status].toUpperCase()}
            </T>
            <T color={bg} b size={width < 375 ? 27 : 32}>
              {x.title}
            </T>
            {rest ? (
              <T color={bg}>Đi bộ nhẹ hoặc thư giãn.</T>
            ) : (
              <View style={{ ...row, gap: 5, flexWrap: "wrap" }}>
                <Clock3 color={bg} size={15} />
                <T color={bg} b size={14}>
                  {u.time} · {x.moves.length} bài
                </T>
              </View>
            )}
          </View>
          <View style={{ width: "42%", aspectRatio: 1.09 }}>
            <Print type={x.type} color={color} />
          </View>
        </View>
        {active && (
          <B
            icon={Play}
            title={draft ? "Tiếp tục buổi tập" : "Bắt đầu buổi tập"}
            ink="#F5F6F1"
            style={{ backgroundColor: bg, minHeight: 50 }}
            on={open}
          />
        )}
        {x.type === "swim" && (
          <T size={14} color={bg}>
            {u.swimText}
          </T>
        )}
      </View>
      <View style={{ ...spread, marginVertical: -9, flexWrap: "wrap", gap: 3 }}>
        {active ? (
          <Pressable
            accessibilityRole="button"
            style={{ ...row, minHeight: 44, gap: 6 }}
            onPress={() =>
              Alert.alert(
                "Dời buổi hôm nay?",
                draft
                  ? "Phần chưa lưu sẽ mất khi bạn dời lịch."
                  : "Các buổi liền sau sẽ lùi một ngày đến ngày nghỉ gần nhất.",
                [{ text: "Hủy" }, { text: "Dời lịch", onPress: skip }],
              )
            }
          >
            <CalendarClock size={16} color={muted} />
            <T size={14} color={muted}>
              Dời sang mai
            </T>
          </Pressable>
        ) : (
          <Pressable
            style={{ justifyContent: "center", minHeight: 44 }}
            onPress={() => select(0)}
          >
            <T size={14}>Về hôm nay</T>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          style={{ ...row, minHeight: 44, gap: 4 }}
          onPress={() => select(start ? 0 : 7)}
        >
          {!!start && <ChevronLeft color={white} size={16} />}
          <T size={14} b>
            {start ? "Về tuần này" : "Tuần sau"}
          </T>
          {!start && <ChevronRight color={white} size={16} />}
        </Pressable>
      </View>
      <View style={{ gap: 8 }}>
        <View style={spread}>
          <T size={14} b>
            7 ngày qua
          </T>
          <T size={14} color={lime} b>
            {count}/{u.days} buổi · {Math.round((count / u.days) * 100)}%
          </T>
        </View>
        <View style={{ ...row, gap: 5 }}>
          {Array.from({ length: 7 }, (_, k) => {
            const dateKey = new Date(Date.parse(u.today) - (6 - k) * 86400000)
              .toISOString()
              .slice(0, 10);
            const log = u.logs.find((l) => l.date === dateKey);
            return (
              <View key={k} style={{ flex: 1, gap: 4, alignItems: "center" }}>
                <View
                  style={{
                    height: 6,
                    width: "100%",
                    borderRadius: 4,
                    backgroundColor: tones[log?.type] || edge,
                  }}
                />
                <T size={12} color={log ? white : muted}>
                  {weekday(dateKey)}
                </T>
              </View>
            );
          })}
        </View>
      </View>
      {x.moves.length > 0 && (
        <View>
          <View style={spread}>
            <H>Bài tập trong buổi</H>
            <T size={13} color={muted}>
              {x.moves.reduce((n, e) => n + e.sets, 0)} hiệp
            </T>
          </View>
          {x.moves.map((e, k) => (
            <Exercise index={k} key={e.id} e={e} />
          ))}
        </View>
      )}
      {tips.map((s, k) => (
        <T key={k} color={muted} size={14}>
          {s}
        </T>
      ))}
    </>
  );
}
export function Player({ draft: d, set, timer, save, busy }) {
  const { muted, lime } = usePalette();
  const swim = d.type === "swim";
  const prop = (key, label, numeric = true) => (
    <Field
      style={{ flex: 1 }}
      label={label}
      numeric={numeric}
      value={d[key]}
      set={(v) => set({ ...d, [key]: v })}
    />
  );
  return (
    <>
      <View style={spread}>
        <H>{d.title}</H>
        <T b color={lime}>
          {d.rows.reduce((v, a) => v + a.sets, 0)} /{" "}
          {d.moves.reduce((v, a) => v + a.sets, 0)} hiệp
        </T>
      </View>
      <Timer timer={timer} mini />
      <T color={muted}>
        Chạm tên bài để xem kỹ thuật. Mỗi lần nhấn +1 hiệp sẽ bắt đầu đếm nghỉ.
        Nhập mức gắng sức RPE từ 1 đến 10.
      </T>
      {d.rows.map((e, i) => {
        function edit(p) {
          set({
            ...d,
            rows: d.rows.map((v, k) => (k === i ? { ...v, ...p } : v)),
          });
        }
        function field(k, l) {
          return (
            <Field
              style={{ flex: 1 }}
              numeric
              label={l}
              value={e[k]}
              set={(v) => edit({ [k]: v })}
            />
          );
        }
        return (
          <Exercise key={e.id} e={d.moves[i]}>
            <View style={row}>
              {!swim && field("kg", "Tạ (kg)")}
              {field("reps", swim ? "Mét/lượt" : "Lần/hiệp")}
              {field("rpe", "RPE")}
            </View>
            <View style={spread}>
              <B
                compact
                title="−"
                disabled={!e.sets}
                on={() => edit({ sets: e.sets - 1 })}
              />
              <T b>
                {e.sets} / {d.moves[i].sets} hiệp
              </T>
              <B
                primary
                compact
                title="1 hiệp"
                icon={Plus}
                disabled={e.sets >= d.moves[i].sets}
                on={() => {
                  edit({ sets: e.sets + 1 });
                  timer.reset(e.rest, true);
                }}
              />
            </View>
          </Exercise>
        );
      })}
      {swim && (
        <View style={row}>
          {prop("meters", "Tổng mét bơi")}
          {prop("minutes", "Số phút bơi")}
        </View>
      )}
      {prop("feedback", "Cảm nhận sau buổi tập (tùy chọn)", false)}
      <B
        primary
        disabled={busy}
        icon={Check}
        title="Lưu và kết thúc"
        on={save}
      />
    </>
  );
}
export function Stats({ u }) {
  const { tones: colors, muted, lime, blue, card, edge } = usePalette();
  const peak = Math.max(
    1,
    ...u.logs
      .filter((l) => Date.parse(u.today) - Date.parse(l.date) < 604800000)
      .map((l) => l.rows.reduce((s, a) => s + a.sets, 0)),
  );
  const m = u.logs.reduce((n, x) => n + x.meters, 0);
  return (
    <>
      <View style={card}>
        <T color={muted}>TỔNG QUÃNG ĐƯỜNG BƠI</T>
        <T b color={blue} size={36}>
          {m} m
        </T>
        <T>
          {u.logs.length} buổi đã ghi · {u.weight} kg · {u.height} cm
        </T>
      </View>
      <Trends u={u} />
      <H>Hoạt động 7 ngày</H>
      <View style={{ ...card, ...row, alignItems: "flex-end" }}>
        {Array.from({ length: 7 }, (_, i) => {
          const day = new Date(Date.parse(u.today) - (6 - i) * 86400000)
            .toISOString()
            .slice(0, 10);
          const l = u.logs.find((x) => x.date === day),
            n = l?.rows.reduce((s, a) => s + a.sets, 0) || 0;
          return (
            <View key={day} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <T size={12}>{n}</T>
              <View
                style={{
                  width: 21,
                  borderRadius: 6,
                  height: (110 * n) / peak + 4,
                  backgroundColor: colors[l?.type] || "#434C51",
                }}
              />
              <T color={muted} size={12}>
                {weekday(day)}
              </T>
            </View>
          );
        })}
      </View>
      <T color={muted} size={13}>
        Số hiệp đã ghi theo ngày
      </T>
      {Object.keys(u.targets || {}).length > 0 && (
        <View style={card}>
          <H>Mục tiêu theo RPE</H>
          {Object.entries(u.targets).map(([id, target]) => {
            const last = u.logs
              .flatMap((l) => l.rows)
              .find((r) => String(r.id) === id);
            return last ? (
              <T key={id}>
                {last.name} · {target.kg ? target.kg + " kg · " : ""}
                {target.reps} lần
              </T>
            ) : null;
          })}
        </View>
      )}
      <H>Nhật ký tập luyện</H>
      {!u.logs.length && (
        <T color={muted}>Hoàn thành buổi đầu tiên để xem kết quả.</T>
      )}
      {u.logs.map((l) => (
        <View key={l.date} style={card}>
          <T b color={colors[l.type]}>
            {l.title} · {l.date}
          </T>
          {l.meters > 0 && (
            <T>
              {l.meters} m trong {l.minutes} phút
            </T>
          )}
          {l.rows.map((a) => (
            <T key={a.id} size={14}>
              {a.name} · {a.sets} × {a.reps}
              {l.meters ? " m" : " lần · " + a.kg + " kg"} · RPE {a.rpe}
            </T>
          ))}
          {!!l.feedback && <T color={muted}>{l.feedback}</T>}
        </View>
      ))}
      <H>Lịch sử cơ thể</H>
      {u.metrics.map((m, i) => (
        <T key={i}>
          {m.date} · {m.weight} kg · {m.height} cm
        </T>
      ))}
    </>
  );
}
