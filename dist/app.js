"use strict";

const profileUrl = "https://api.ivr.fi/v2/twitch/user?login=dawgonosik";
const storageKey = "dawgonosik-last-seen";
const initialLastSeenAt = Date.parse("2026-12-11T08:55:33.139203Z");

const view = Object.fromEntries([
  "status", "status-label", "heading", "sync", "days", "hours", "minutes", "seconds",
].map(id => [id, document.getElementById(id)]));

const offlineHeading = view.heading.textContent;
let lastSeenAt = loadLastSeenTime();
let clockFrom = lastSeenAt;
let refreshing = false;

function loadLastSeenTime() {
  try {
    const saved = Number(localStorage.getItem(storageKey));
    if (Number.isFinite(saved) && saved >= initialLastSeenAt) return saved;
  } catch {
    // The timer also works without browser storage.
  }
  return initialLastSeenAt;
}

function rememberLastSeenTime(value) {
  lastSeenAt = value;
  try {
    localStorage.setItem(storageKey, String(value));
  } catch {
    // Keep the latest timestamp in memory if storage is unavailable.
  }
}

function renderClock() {
  const elapsed = Number.isFinite(clockFrom)
    ? Math.max(0, Math.floor((Date.now() - clockFrom) / 1000))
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

function render(mode, liveStartedAt) {
  clockFrom = mode === "live" ? liveStartedAt : lastSeenAt;

  const labels = {
    loading: "Проверяем канал",
    live: "В эфире",
    offline: "Офлайн",
    stale: "Статус недоступен",
  };
  const messages = {
    loading: "Проверяем данные Twitch",
    live: "Статус канала обновляется автоматически",
    offline: "По отметке «Последний раз в эфире» на Twitch",
    stale: "Таймер идёт по последним доступным данным.",
  };

  view.status.dataset.mode = mode;
  view["status-label"].textContent = labels[mode];
  view.heading.textContent = mode === "live" ? "СТРИМ ИДЁТ УЖЕ" : offlineHeading;
  view.sync.textContent = messages[mode];
  renderClock();
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const response = await fetch(profileUrl, {
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Status " + response.status);

    const [channel] = await response.json();
    if (channel?.login !== "dawgonosik" || !Object.hasOwn(channel, "stream")) {
      throw new Error("Unexpected channel data");
    }

    if (channel.stream) {
      const liveStartedAt = Date.parse(channel.stream.createdAt || channel.stream.startedAt);
      render("live", liveStartedAt);
      return;
    }

    // For this offline channel, the profile timestamp matches Twitch's "Last live" time.
    const offlineAt = Date.parse(channel.lastBroadcast?.startedAt);
    if (!Number.isFinite(offlineAt)) throw new Error("Missing last live time");
    if (offlineAt > lastSeenAt) rememberLastSeenTime(offlineAt);
    render("offline");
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
