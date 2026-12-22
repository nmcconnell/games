/** Ball colours for pass-and-play, in turn order. */
export const PLAYER_BALLS = [
  { color: "#ffffff", name: "White" },
  { color: "#ffd23f", name: "Mustard" },
  { color: "#7fd1f5", name: "Lake blue" },
  { color: "#ff8a7a", name: "Coral" },
] as const;

export const THEME_STORAGE_KEY = "grant-park-putt-putt-theme";

/** Runs before paint so a saved light or dark choice is already on the page. */
export const THEME_BOOT = `(function(){try{var k=${JSON.stringify("grant-park-putt-putt-theme")};var s=null;try{s=localStorage.getItem(k)}catch(e){}var t=s==="light"||s==="dark"?s:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}catch(e){}})();`;
