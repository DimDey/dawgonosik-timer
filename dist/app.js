"use strict";

const profileUrl = "https://api.ivr.fi/v2/twitch/user?login=dawgonosik";
const archiveUrl = "https://decapi.me/twitch/videos/dawgonosik?limit=1&type=archive";
const replayUrl = "https://decapi.me/twitch/vod_replay/dawgonosik?minutes=0";
const storageKey = "dawgonosik-last-archive";
const initialArchive = {
  title: "NASRAL ДОБРОЕ УТРО",
  id: "2955340275",
  startedAt: Date.parse("2026-12-11T08:55:33.139203Z"),
  endedAt: Date.parse("2026-12-11T14:20:44.139203Z"),
};

const view = Object.fromEntries([
  "status", "status-label", "subtitle", "details-label", "stream-title",
  "stream-time", "record-link", "sync", "days", "hours", "minutes", "seconds",
].map(id => [id, document.getElementById(id)]));

const moscowDate = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function loadArchive() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && /^\d+$/.test(saved.id) && typeof saved.title === "string" &&
        Number.isFinite(saved.startedAt) && Number.isFinite(saved.endedAt) &&
        saved.startedAt >= initialArchive.startedAt && saved.endedAt >= saved.startedAt) {
      return saved;
    }
  } catch {
    // The timer also works without browser storage.
  }
  return initialArchive;
}

let archive = loadArchive();
let display = { mode: "loading", anchor: archive.endedAt };
let refreshing = false;

function rememberArchive(next) {
  archive = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(archive));
  } catch {
    // Keep the latest archive in memory if storage is unavailable.
  }
}

async function request(url, read) {
  const response = await fetch(url, {
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Status " + response.status);
  return response[read]();
}

function findArchive(broadcast, listing, replay) {
  const startedAt = Date.parse(broadcast?.startedAt);
  const title = broadcast?.title?.trim();
  if (!Number.isFinite(startedAt) || !title) return null;
  if (startedAt === archive.startedAt && title === archive.title) return archive;

  const listed = listing.trim().match(/^(.*) - https:\/\/www\.twitch\.tv\/videos\/(\d+)$/s);
  const duration = replay.trim().match(/^https:\/\/www\.twitch\.tv\/videos\/(\d+)\?t=(\d+)h(\d{1,2})m(\d{1,2})s$/);
  if (!listed || !duration || title !== listed[1].trim() ||
      listed[2] !== duration[1] || listed[2] === archive.id || startedAt < archive.startedAt) {
    return null;
  }

  const seconds = Number(duration[2]) * 3600 + Number(duration[3]) * 60 + Number(duration[4]);
  const endedAt = startedAt + seconds * 1000;
  if (seconds <= 0 || !Number.isFinite(endedAt) || endedAt > Date.now()) return null;

  return { title, id: listed[2], startedAt, endedAt };
}

function renderClock() {
  const elapsed = Number.isFinite(display.anchor)
    ? Math.max(0, Math.floor((Date.now() - display.anchor) / 1000))
    : null;
  const units = elapsed === null ? ["—", "—", "—", "—"] : [
    Math.floor(elapsed / 86400),
    Math.floor(elapsed / 3600) % 24,
    Math.floor(elapsed / 60) % 60,
    elapsed % 60,
  ].map(value => String(value).padStart(2, "0"));

  ["days", "hours", "minutes", "seconds"].forEach((id, index) => {
    if (view[id].textContent !== units[index]) view[id].textContent = units[index];
    view[id].toggleAttribute("data-wide", units[index].length > 2);
  });
}

function render(mode, stream) {
  const live = mode === "live";
  display = { mode, anchor: live ? stream.startedAt : archive.endedAt };
  const labels = {
    loading: "Проверяем канал",
    live: "В эфире",
    offline: "Офлайн",
    pending: "Офлайн",
    stale: "Статус недоступен",
  };
  view.status.dataset.mode = mode;
  view["status-label"].textContent = labels[mode];
  view.subtitle.textContent = live
    ? "Текущий стрим идёт уже"
    : mode === "pending" || mode === "stale"
      ? "С окончания последней доступной записи прошло"
      : "С окончания последнего стрима прошло";
  view["details-label"].textContent = live ? "Текущий стрим" : "Последняя запись";
  view["stream-title"].textContent = live ? stream.title : archive.title;
  const date = view["stream-time"];
  if (Number.isFinite(display.anchor)) {
    date.dateTime = new Date(display.anchor).toISOString();
    date.textContent = (live ? "Начался " : "Закончился около ") +
      moscowDate.format(display.anchor) + " МСК";
  } else {
    date.removeAttribute("datetime");
    date.textContent = "";
  }
  const link = view["record-link"];
  link.hidden = live;
  if (!live) link.href = "https://www.twitch.tv/videos/" + archive.id;

  const messages = {
    loading: "Проверяем данные Twitch",
    live: "Статус канала обновляется автоматически",
    offline: "По данным записи Twitch · статус обновляется автоматически",
    pending: "Ждём данные записи последнего эфира. Пока показана предыдущая запись.",
    stale: "Связь с источником прервалась. Показаны последние доступные данные.",
  };
  view.sync.textContent = messages[mode];
  renderClock();
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const [channel] = await request(profileUrl, "json");
    if (channel?.login !== "dawgonosik" || !Object.hasOwn(channel, "stream")) {
      throw new Error("Unexpected channel data");
    }
    if (channel.stream) {
      render("live", {
        title: channel.lastBroadcast?.title || channel.stream.title || "Прямой эфир",
        startedAt: Date.parse(channel.stream.createdAt || channel.stream.startedAt),
      });
      return;
    }

    const broadcast = channel.lastBroadcast;
    if (Date.parse(broadcast?.startedAt) === archive.startedAt &&
        broadcast?.title?.trim() === archive.title) {
      render("offline");
      return;
    }

    const [listing, replay] = await Promise.all([request(archiveUrl, "text"), request(replayUrl, "text")]);
    const next = findArchive(broadcast, listing, replay);
    if (next) rememberArchive(next);
    render(next ? "offline" : "pending");
  } catch {
    render("stale");
  } finally {
    refreshing = false;
  }
}

render("loading");
refresh();
window.setInterval(renderClock, 250);
window.setInterval(() => { if (!document.hidden) refresh(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
