const key = "namma-saapadu-theme";
const modes = ["system", "light", "dark"];
const query = "(prefers-color-scheme: dark)";
let choice;
let listening = false;
let media;

function normalize(value) {
  return modes.includes(value) ? value : "system";
}

export function readTheme() {
  if (choice) return choice;
  try { choice = normalize(globalThis.localStorage?.getItem(key)); }
  catch { choice = "system"; }
  return choice;
}

function applyTheme() {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  const preference = readTheme();
  root.dataset.theme = preference === "system"
    ? (media?.matches ? "dark" : "light")
    : preference;
}

export function setTheme(value) {
  choice = normalize(value);
  try { globalThis.localStorage?.setItem(key, choice); } catch {}
  applyTheme();
  return choice;
}

export function initializeTheme() {
  if (!listening) {
    media = globalThis.matchMedia?.(query);
    media?.addEventListener?.("change", applyTheme);
    globalThis.addEventListener?.("storage", event => {
      if (event.key === key || event.key === null) {
        choice = undefined;
        applyTheme();
      }
    });
    listening = true;
  }
  applyTheme();
}