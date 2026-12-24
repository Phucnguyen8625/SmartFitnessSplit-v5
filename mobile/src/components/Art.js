import React from "react";
import Svg, { Rect, Path, G, Ellipse, Circle, Line } from "react-native-svg";
import { bg, lime, panel } from "./ui";

// A set of weight plates, drawn axonometrically in local coordinates.
function Plate({ x, r, color }) {
  const a = r * 0.49;
  return (
    <G>
      <Path
        d={`M${x - 10} ${-r}h10v${2 * r}h-10A${a} ${r} 0 0 1 ${x - 10} ${-r}`}
        fill={bg}
        stroke={color}
        strokeWidth="1.6"
      />
      <Ellipse
        cx={x}
        cy="0"
        rx={a}
        ry={r}
        stroke={color}
        strokeWidth="1.6"
        fill={bg}
      />
      <Ellipse
        cx={x}
        cy="0"
        rx={a * 0.78}
        ry={r * 0.78}
        stroke={color}
        strokeWidth="1"
        fill="none"
      />
    </G>
  );
}
export function Print({ type = "upper", color = lime }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 180 160" accessible={false}>
      {type === "swim" ? (
        <G>
          <Circle cx="119" cy="40" r="25" fill={bg} />
          <Path
            d="M-5 99L66 29Q74 22 82 28L143 66L129 80L79 54L44 94Z"
            fill={bg}
          />
          {Array.from({ length: 6 }, (_, i) => (
            <Path
              key={i}
              d="M0 88q15 -13 30 0t30 0t30 0t30 0t30 0t30 0"
              transform={"translate(0 " + i * 11 + ")"}
              stroke={bg}
              strokeWidth="6"
              fill="none"
            />
          ))}
        </G>
      ) : type === "rest" ? (
        <G>
          <Path
            d="M105 12 A68 68 0 1 0 166 102 A70 70 0 0 1 105 12"
            fill={bg}
          />
          <Path
            d="M142 20q1 28 24 30q-23 2 -24 30q-2 -28 -24 -30q22 -2 24 -30"
            fill={bg}
          />
        </G>
      ) : (
        <G
          transform={
            type === "lower"
              ? "translate(88 78) rotate(30)"
              : "translate(90 80) rotate(-34)"
          }
        >
          {[-60, -48].map((x) => (
            <Plate key={x} x={x} r={x === -60 ? 41 : 52} color={color} />
          ))}
          <Rect
            x="-51"
            y="-10"
            width="104"
            height="20"
            rx="6"
            fill={bg}
            stroke={color}
            strokeWidth="1.4"
          />
          {Array.from({ length: 17 }, (_, i) => (
            <Line
              key={i}
              x1={-32 + i * 4}
              x2={-29 + i * 4}
              y1="-7"
              y2="7"
              stroke={color}
              strokeWidth="1.1"
            />
          ))}
          <Plate x={53} r={52} color={color} />
          <Plate x={66} r={41} color={color} />
          <Plate x={76} r={15} color={color} />
        </G>
      )}
    </Svg>
  );
}
export function Dial({ fraction, color }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 300 300" accessible={false}>
      <Circle
        cx={150}
        cy={150}
        r={143}
        fill="none"
        stroke={panel}
        strokeWidth={9}
      />
      {fraction > 0 && (
        <Circle
          cx={150}
          cy={150}
          r={143}
          fill="none"
          stroke={color}
          strokeWidth={9}
          strokeDasharray={[899, 899]}
          strokeDashoffset={899 * (1 - fraction)}
          transform="rotate(-90 150 150)"
          strokeLinecap="round"
        />
      )}
      {Array.from({ length: 60 }, (_, i) => (
        <Line
          key={i}
          x1={150}
          x2={150}
          y1={21}
          y2={i % 5 ? 27 : 34}
          stroke={i % 5 ? "#51585c" : color}
          strokeWidth={i % 5 ? 1.4 : 2.6}
          transform={"rotate(" + i * 6 + " 150 150)"}
        />
      ))}
    </Svg>
  );
}
