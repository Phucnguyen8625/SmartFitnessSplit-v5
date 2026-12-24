import React from "react";
import { View, Text, Pressable, TextInput } from "react-native";
export const bg = "#101315",
  panel = "#1D2226",
  lime = "#DAF866",
  muted = "#ADB7BE",
  white = "#F5F6F1",
  blue = "#82DDFA";
export const row = { flexDirection: "row", alignItems: "center", gap: 10 },
  wrap = { ...row, flexWrap: "wrap" },
  spread = { ...row, justifyContent: "space-between" },
  card = { backgroundColor: panel, borderRadius: 16, padding: 18, gap: 12 },
  small = { fontSize: 12, fontWeight: "700", letterSpacing: 1 };
export function T({ children, color, size = 15, b = false, style, ...props }) {
  const { white } = usePalette();
  return (
    <Text
      {...props}
      style={[
        {
          color: color || white,
          fontSize: size,
          fontWeight: b ? (size >= 26 ? "800" : "700") : "400",
          letterSpacing: size >= 26 ? -1.1 : size >= 17 ? -0.3 : 0,
          lineHeight: Math.ceil(size * 1.35),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function H({ children }) {
  return (
    <T b size={21}>
      {children}
    </T>
  );
}
export function B({
  ink,
  title,
  on,
  primary,
  icon: Icon,
  disabled,
  style,
  compact = false,
}) {
  const { bg, lime, white, button } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      onPress={on}
      style={({ pressed }) => [
        {
          ...row,
          justifyContent: "center",
          paddingHorizontal: compact ? 13 : 17,
          minHeight: compact ? 44 : 54,
          borderRadius: compact ? 11 : 14,
          backgroundColor: primary ? lime : button,
          opacity: pressed || disabled ? 0.55 : 1,
        },
        style,
      ]}
    >
      {Icon && <Icon color={ink || (primary ? bg : white)} size={19} />}
      <T
        style={{ flexShrink: 1, textAlign: "center" }}
        b
        color={ink || (primary ? bg : white)}
        size={compact ? 13 : 15}
      >
        {title}
      </T>
    </Pressable>
  );
}
export function Field({ label, value, set, numeric, style, ...p }) {
  const { white, muted, input, lime, edge } = usePalette();
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      <T size={13} color={muted}>
        {label}
      </T>
      <TextInput
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        accessibilityLabel={label}
        placeholderTextColor={muted}
        value={String(value ?? "")}
        onChangeText={(t) => set(numeric ? t.replace(",", ".") : t)}
        keyboardType={numeric ? "decimal-pad" : "default"}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: 12,
          fontSize: 16,
          color: white,
          backgroundColor: input,
          borderColor: focus ? lime : edge,
          borderWidth: 1,
        }}
        {...p}
      />
    </View>
  );
}
export function Form({ form: f, set, gear, signup }) {
  const { muted } = usePalette();
  const prop = (k, label, numeric = false, extra = {}) => (
    <Field
      key={k}
      label={label}
      value={f[k]}
      set={(v) => set({ ...f, [k]: v })}
      numeric={numeric}
      {...extra}
    />
  );
  return (
    <>
      <H>{signup ? "Tài khoản" : "Thông tin cá nhân"}</H>
      {prop("name", "Họ và tên")}
      {signup && (
        <>
          {prop("username", "Tên đăng nhập")}
          {prop("email", "Email", false, { keyboardType: "email-address" })}
          {prop("password", "Mật khẩu · ít nhất 6 ký tự", false, {
            secureTextEntry: true,
          })}
        </>
      )}
      {prop("phone", "Điện thoại (tùy chọn)", false, {
        keyboardType: "phone-pad",
      })}
      <View style={row}>
        {prop("height", "Chiều cao (cm)", true, { style: { flex: 1 } })}
        {prop("weight", "Cân nặng (kg)", true, { style: { flex: 1 } })}
      </View>
      <H>Lịch và dụng cụ</H>
      <T b>Số buổi mỗi tuần</T>
      <View style={row}>
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <B
            compact
            key={i}
            title={i}
            primary={f.days === i}
            style={{ flex: 1, paddingHorizontal: 0 }}
            on={() => set({ ...f, days: i })}
          />
        ))}
      </View>
      <T b>Dụng cụ và nơi tập</T>
      <T color={muted} size={13}>
        Để trống nếu chỉ tập với trọng lượng cơ thể. Chọn Hồ bơi để xen kẽ buổi
        bơi.
      </T>
      <View style={wrap}>
        {gear.map((g) => (
          <B
            compact
            key={g}
            primary={f.gear.includes(g)}
            title={g}
            on={() =>
              set({
                ...f,
                gear: f.gear.includes(g)
                  ? f.gear.filter((x) => x !== g)
                  : [...f.gear, g],
              })
            }
          />
        ))}
      </View>
      {prop("maxKg", "Mức tạ tối đa mỗi tay (kg)", true)}
      <View style={row}>
        {prop("time", "Giờ tập (HH:mm)", false, { style: { flex: 1 } })}
        {prop("city", "Thành phố", false, { style: { flex: 1 } })}
      </View>
      <B
        title={f.remind ? "✓  Nhắc trước 30 phút" : "Bật nhắc trước 30 phút"}
        primary={f.remind}
        on={() => set({ ...f, remind: !f.remind })}
      />
    </>
  );
}

const dark = {
  bg,
  panel,
  lime,
  muted,
  white,
  blue,
  card,
  light: false,
  edge: "#3A4246",
  input: "#1A1F22",
  button: "#272D31",
  tones: { upper: lime, swim: blue, lower: "#FFC585", rest: "#C2B4FF" },
};
const day = {
  bg: "#F2F5EF",
  panel: "#FFFFFF",
  lime: "#356016",
  muted: "#52605E",
  white: "#152128",
  blue: "#006688",
  card: { ...card, backgroundColor: "#FFFFFF" },
  light: true,
  edge: "#C7D1CB",
  input: "#FFFFFF",
  button: "#DFE7DF",
  tones: {
    upper: "#356016",
    swim: "#006688",
    lower: "#934100",
    rest: "#594496",
  },
};
const Theme = React.createContext(dark);
export function Palette({ light, children }) {
  return <Theme.Provider value={light ? day : dark}>{children}</Theme.Provider>;
}
export const usePalette = () => React.useContext(Theme);
