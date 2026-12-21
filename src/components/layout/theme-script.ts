export const THEME_STORAGE_KEY = "kh-theme";

/** Inline script (rendered with the CSP nonce) that applies a stored theme before first paint. */
export const themeInitScript = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
