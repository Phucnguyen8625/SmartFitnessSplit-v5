import React from "react";
import { View } from "react-native";
import { T, usePalette } from "./ui";

export function timeLabel(at) {
  const d = new Date(at),
    n = (Date.now() - d.getTime()) / 60000;
  if (n < 1) return "Vừa xong";
  if (n < 60) return Math.floor(n) + " phút trước";
  if (n < 1440) return Math.floor(n / 60) + " giờ trước";
  return d.toLocaleDateString("vi-VN", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
}
export function Avatar({ person, size = 44 }) {
  const { lime, bg } = usePalette();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: lime,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <T b size={size / 2.5} color={bg}>
        {(person.name || person.username || "?")
          .trim()
          .split(/\s+/)
          .pop()[0]
          .toUpperCase()}
      </T>
    </View>
  );
}
