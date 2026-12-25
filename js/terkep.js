// Melyik térképen játszunk: a valódi, 1:1 méretarányú Budapesten vagy a kicsinyített országtérképen. A választás a lap újratöltésekor lép életbe.
const KEY = 'mento-terkep';
function saved() {
  const q = new URLSearchParams(location.search).get('terkep'); if (q) return q;
  try { const v = localStorage.getItem(KEY); if (v) return v; } catch { /* nincs tárhely */ }
  return window.name.startsWith(KEY + ':') ? window.name.slice(KEY.length + 1) : 'budapest';
}
export const BP = saved() !== 'orszag';
export function chooseMap(k) {
  try { localStorage.setItem(KEY, k); } catch { /* nincs tárhely */ }
  window.name = KEY + ':' + k; location.reload();
}
