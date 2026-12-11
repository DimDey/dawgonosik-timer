"use strict";

const profileUrl = "https://api.ivr.fi/v2/twitch/user?login=dawgonosik";
const storageKey = "dawgonosik-last-seen";
const initialStreamStartedAt = Date.parse("2026-12-11T08:55:33.139203Z");

const pastStream = document.getElementById("past-stream");
const pastStreamDescription = document.getElementById("clock-description");
const liveStream = document.getElementById("live-stream");
const pastDigits = pastStream.querySelectorAll(".digit");
const liveDigits = liveStream.querySelectorAll(".digit");
const nextStream = document.getElementById("next-stream");
const nextStreamTime = document.getElementById("next-stream-time");

const moscowTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const twoHours = 2 * 60 * 60 * 1000;
let lastStreamStartedAt = loadStreamStart();
let liveStartedAt = null;
let refreshing = false;

function loadStreamStart() {
  try {
    const saved = Number(localStorage.getItem(storageKey));
    if (Number.isFinite(saved) && saved >= initialStreamStartedAt) return saved;
  } catch {
    // The timer also works without browser storage.
  }
  return initialStreamStartedAt;
}

function rememberStreamStart(value) {
  lastStreamStartedAt = value;
  try {
    localStorage.setItem(storageKey, String(value));
  } catch {
    // Keep the latest timestamp in memory if storage is unavailable.
  }
}

function renderDuration(digits, duration) {
  const elapsed = Math.max(0, Math.floor(duration / 1000));
  const units = duration === null ? ["—", "—", "—", "—"] : [
    Math.floor(elapsed / 86400),
    Math.floor(elapsed / 3600) % 24,
    Math.floor(elapsed / 60) % 60,
    elapsed % 60,
  ].map(value => String(value).padStart(2, "0"));

  digits.forEach((digit, index) => {
    if (digit.textContent !== units[index]) digit.textContent = units[index];
    digit.toggleAttribute("data-wide", units[index].length > 2);
  });
}

function renderClock() {
  const now = Date.now();
  const pastClockUntil = liveStream.hidden ? now : liveStartedAt;
  renderDuration(pastDigits, pastClockUntil === null ? null : pastClockUntil - lastStreamStartedAt);

  if (!liveStream.hidden) {
    renderDuration(liveDigits, liveStartedAt === null ? null : now - liveStartedAt);
  }

  if (nextStream.hidden) return;

  const nextStreamAt = new Date(Math.floor(now / 1000) * 1000 + twoHours);
  const dateTime = nextStreamAt.toISOString();
  if (nextStreamTime.dateTime !== dateTime) {
    nextStreamTime.dateTime = dateTime;
    nextStreamTime.textContent = moscowTime.format(nextStreamAt);
  }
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

    const isLive = Boolean(channel.stream);
    const reportedLiveStart = Date.parse(channel.stream?.createdAt || channel.stream?.startedAt);
    const knownLiveStart = Number.isFinite(reportedLiveStart) ? reportedLiveStart : liveStartedAt;
    const currentLiveStart = isLive ? knownLiveStart : null;
    const broadcastStartedAt = Date.parse(channel.lastBroadcast?.startedAt);
    const completedBefore = isLive ? currentLiveStart : Infinity;

    // The last observed live start also covers a broadcast that just ended before the profile updated.
    for (const startedAt of [broadcastStartedAt, liveStartedAt]) {
      if (completedBefore !== null && startedAt > lastStreamStartedAt && startedAt < completedBefore) {
        rememberStreamStart(startedAt);
      }
    }

    liveStartedAt = currentLiveStart;
    liveStream.hidden = !isLive;
    nextStream.hidden = isLive;
    pastStreamDescription.textContent = isLive
      ? "Время между началом прошлого и текущего эфиров"
      : "Столько времени прошло с начала прошлого эфира";
    renderClock();
  } catch {
    // Keep counting from the last known broadcast when the request fails.
  } finally {
    refreshing = false;
  }
}

renderClock();
refresh();
window.setInterval(renderClock, 250);
window.setInterval(() => { if (!document.hidden) refresh(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
