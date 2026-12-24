const axios = require("axios");
const crypto = require("node:crypto");
const { clock } = require("./engine");
function services(env = process.env, http = axios) {
  const weatherName =
    env.WEATHER_DEMO === "rain"
      ? "Mô phỏng"
      : env.WEATHER_KEY
        ? "OpenWeather"
        : "Open-Meteo";
  async function weather(city) {
    const options = { timeout: 9000 };
    if (env.WEATHER_DEMO === "rain")
      return { rain: true, temp: 18, source: weatherName, city };
    if (env.WEATHER_KEY) {
      const { data } = await http.get(
        "https://api.openweathermap.org/data/2.5/weather",
        {
          ...options,
          params: { q: city, appid: env.WEATHER_KEY, units: "metric" },
        },
      );
      if (!Number.isFinite(data.main?.temp) || !data.weather?.length)
        throw Error("Thời tiết chưa khả dụng");
      return {
        rain: data.weather.some((x) =>
          ["Rain", "Thunderstorm", "Drizzle"].includes(x.main),
        ),
        temp: data.main.temp,
        source: weatherName,
        city: data.name || city,
      };
    }
    const lookup = await http.get(
      "https://geocoding-api.open-meteo.com/v1/search",
      { ...options, params: { name: city, count: 1 } },
    );
    const point = lookup.data.results?.[0];
    if (!point) throw Error("Không tìm thấy thành phố");
    const { data } = await http.get("https://api.open-meteo.com/v1/forecast", {
      ...options,
      params: {
        latitude: point.latitude,
        longitude: point.longitude,
        current: "temperature_2m,weather_code",
      },
    });
    const t = data.current?.temperature_2m,
      w = data.current?.weather_code;
    if (!Number.isFinite(t) || !Number.isFinite(w))
      throw Error("Thiếu dữ liệu");
    return {
      rain: (w >= 51 && w <= 67) || (w >= 80 && w <= 82) || w >= 95,
      temp: t,
      source: weatherName,
      city: point.name,
    };
  }
  async function bot(method, body) {
    if (!env.BOT_TOKEN) throw Error("Thiếu BOT_TOKEN");
    const r = await http.post(
      "https://api.telegram.org/bot" + env.BOT_TOKEN + "/" + method,
      body,
      { timeout: 6000 },
    );
    if (!r.data.ok) throw Error("Telegram không phản hồi");
    return r.data.result;
  }
  const pairs = new Map();
  let offset = 0;
  async function pair(id) {
    const me = await bot("getMe", {});
    const code = crypto.randomBytes(16).toString("hex");
    pairs.set(id, { code, expires: Date.now() + 600000 });
    return "https://t.me/" + me.username + "?start=" + code;
  }
  async function poll(db) {
    for (const [id, p] of pairs) if (Date.now() > p.expires) pairs.delete(id);
    if (!pairs.size) return;
    const list = await bot("getUpdates", {
      offset,
      timeout: 0,
      allowed_updates: ["message"],
    });
    for (const x of list) {
      const m = x.message;
      if (m?.chat?.type === "private" && m.from?.id === m.chat.id) {
        for (const [id, p] of pairs) {
          if (m.text !== "/start " + p.code || p.expires < Date.now()) continue;
          if (db.users.has(id))
            await db.update(id, (u, exists) => {
              if (!exists) throw Error("Đã xóa");
              if (!u.blocked) {
                u.chat = String(m.chat.id);
                u.linked = true;
                u.delivery = null;
              }
            });
          pairs.delete(id);
        }
      }
      offset = x.update_id + 1;
    }
  }
  async function send(u, text) {
    if (!u.linked || !u.chat) throw Error("Chưa liên kết");
    return bot("sendMessage", { chat_id: u.chat, text });
  }
  return {
    weatherName,
    weather,
    send,
    pair,
    poll,
    unlink: (id) => pairs.delete(id),
    enabled: !!env.BOT_TOKEN,
  };
}
const live = services();
module.exports = { services, live };
if (require.main === module)
  live
    .weather("Hanoi")
    .then(console.log)
    .catch((e) => console.log(e.code, e.response?.status));
