import React from "react";
import { Image, View, ActivityIndicator } from "react-native";
import { base } from "../services/api";
import { exercisePhotos } from "../data/exercisePhotos";
import Svg, { Path, Circle, G } from "react-native-svg";
import { T, lime, muted, blue, bg } from "./ui";
// Two schematic poses per built-in movement. Each frame has head, trunk/legs, arms and apparatus.
const stand = "M60 37V66L48 106M60 66L72 106";
const upright = [60, 25, stand, "M60 40L42 65M60 40L78 65"];
const squat = [76, 39, "M70 50L43 78L77 79L71 106", "M70 51L95 52L100 52"];
const horizontal = "M42 61H80L109 59M80 61L109 66";
const poses = [
  [
    [
      60,
      44,
      "M60 56V84L49 106M60 84L71 106",
      "M60 58L45 44L32 19M60 58L75 44L88 19",
      "M15 19H105",
    ],
    [
      60,
      12,
      "M60 24V60L50 94M60 60L70 94",
      "M60 29L31 45L32 19M60 29L89 45L88 19",
      "M15 19H105",
    ],
  ],
  ["M37 64L53 71L53 44", "M37 64L37 20"].map((a, i) => [
    21,
    62,
    "M34 64H91L98 102",
    a,
    "M10 75H77M23 75V102M67 75V102 " + (i ? "M27 20H47" : "M43 44H63"),
  ]),
  ["M42 39L42 79", "M42 39L67 24L64 50"].map((a, i) => [
    28,
    34,
    "M41 39L80 58L68 80L80 105",
    a,
    i ? "M55 50H73" : "M33 79H51",
  ]),
  [
    [
      60,
      33,
      "M60 45V71L49 105M60 71L71 105",
      "M60 48H32V25M60 48H88V25",
      "M22 25H42M78 25H98",
    ],
    [
      60,
      33,
      "M60 45V71L49 105M60 71L71 105",
      "M60 48L39 10M60 48L81 10",
      "M29 10H49M71 10H91",
    ],
  ],
  [
    [60, 26, stand, "M60 42L43 61M60 42L77 61", "M43 61H77"],
    [60, 26, stand, "M60 42L9 45M60 42L111 45", "M9 48H111"],
  ],
  [
    [17, 47, "M30 52L107 97", "M30 52V98", "M10 104H112"],
    [17, 77, "M30 80L107 97", "M30 80L50 69L31 98", "M10 104H112"],
  ],
  [
    [60, 20, stand, "M60 36L31 26M60 36L89 26"],
    [60, 20, stand, "M60 36L27 7M60 36L93 7"],
  ],
  [
    [60, 24, stand, "M60 36L40 7M60 36L80 7"],
    [60, 24, stand, "M60 36L36 54L28 28M60 36L84 54L92 28"],
  ],
  [
    [60, 24, stand, "M60 39L76 57V35", "M69 35H83"],
    [...squat.slice(0, 3), "M70 51L85 67V45", "M78 45H92"],
  ],
  [
    [60, 24, stand, "M60 39L69 72", "M59 72H79"],
    [91, 48, "M77 50L40 60L54 80L50 106", "M77 50V88", "M67 88H87"],
  ],
  [
    [...upright, "M48 88H72"],
    [60, 25, "M60 37V66L26 106M60 66L82 106", upright[3], "M42 88H74"],
  ],
  [upright, squat],
  [
    [16, 94, "M29 94H63L83 64L104 98", "M29 94L57 99"],
    [16, 94, "M29 94L55 73L82 52L104 98", "M29 94L57 99"],
  ],
  [
    [60, 20, "M60 32V62L60 100H76", upright[3]],
    [60, 12, "M60 24V54L60 92L76 100", "M60 30L76 55"],
  ],
  [
    [32, 61, horizontal, "M43 61L9 57M43 61L9 65"],
    [
      32,
      61,
      "M42 61H77L93 38L109 50M77 61L93 84L109 72",
      "M43 61L34 33L10 51M43 61L34 89L10 71",
    ],
  ],
  [
    [32, 61, horizontal, "M43 61L10 45M43 61L76 76"],
    [32, 61, horizontal, "M43 61L76 45M43 61L10 76"],
  ],
];
export function Technique({ e }) {
  return <ExercisePhoto key={e.id + "|" + (e.photo || "")} e={e} />;
}

function ExercisePhoto({ e }) {
  const [failed, setFailed] = React.useState([]);
  const defaults = exercisePhotos[e.id] || [];
  const custom = e.photo && base + e.photo;
  const urls = custom && !failed.includes(custom)
    ? [custom]
    : defaults.filter((url) => !failed.includes(url));
  if (!urls.length) return <Diagram e={e} />;
  return (
    <View style={{ flexDirection: "row", gap: 3, borderRadius: 12, overflow: "hidden" }}>
      {urls.map((url, i) => (
        <PhotoFrame key={url} url={url} paired={urls.length > 1}
          label={e.name + (urls.length > 1 ? (i ? " · Tư thế 2" : " · Tư thế 1") : "")}
          onError={() => setFailed((old) => [...old, url])} />
      ))}
    </View>
  );
}

function PhotoFrame({ url, paired, label, onError }) {
  const [ratio, setRatio] = React.useState(null);
  return (
    <View style={{ flex: 1, aspectRatio: paired ? 0.78 : ratio || 1.6,
      maxHeight: 370, backgroundColor: "#171a1d", justifyContent: "center" }}>
      {!ratio && <ActivityIndicator color={lime} />}
      <Image
        source={{ uri: url, cache: "force-cache" }}
        accessibilityLabel={label}
        resizeMode="contain"
        style={{ position: "absolute", width: "100%", height: "100%" }}
        onLoad={({ nativeEvent: { source } }) =>
          setRatio(source?.width && source.height ? source.width / source.height : 1.6)}
        onError={onError}
      />
    </View>
  );
}

function Diagram({ e }) {
  const pair = poses[e.id - 1];
  if (!pair) return null;
  const color = e.type === "swim" ? blue : lime;
  return (
    <View style={{ backgroundColor: bg, borderRadius: 12, padding: 10 }}>
      <Svg width="100%" height={125} viewBox="0 0 280 120">
        {pair.map(([x, y, body, arms, tool], i) => (
          <G
            key={i}
            transform={"translate(" + i * 160 + " 0)"}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Path d={body} fill="none" stroke="#c6d1da" strokeWidth={8} />
            <Circle cx={x} cy={y} r={9} fill="#c6d1da" />
            <Path d={arms} fill="none" stroke={color} strokeWidth={6} />
            {!!tool && (
              <Path d={tool} fill="none" stroke={muted} strokeWidth={4} />
            )}
          </G>
        ))}
        <Path
          d="M129 60H151L144 53M151 60L144 67"
          fill="none"
          stroke={color}
          strokeWidth={3}
        />
      </Svg>
      <T style={{ textAlign: "center" }} size={13} color={muted}>
        Minh họa · {e.name}
      </T>
    </View>
  );
}
