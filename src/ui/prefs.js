// Small remembered choices of the interface (what is folded away, what has been said).
export const readPref = (key) => { try { return JSON.parse(localStorage.getItem('voracity.' + key)) || {}; } catch { return {}; } };
export const writePref = (key, v) => { try { localStorage.setItem('voracity.' + key, JSON.stringify(v)); } catch { /* private mode */ } };
