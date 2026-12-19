// Python 的 tuple 比較、min(key=)、sorted(key=)：布林當 0/1，陣列逐項比較，排序穩定。
export function cmp(a, b) {
  if (Array.isArray(a)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmp(a[i], b[i]); if (c) return c; }
    return a.length - b.length;
  }
  if (typeof a === "boolean") a = +a;
  if (typeof b === "boolean") b = +b;
  return a < b ? -1 : a > b ? 1 : 0;
}
export const sortBy = (arr, key) => arr.map((x, i) => [key(x), i, x]).sort((p, q) => cmp(p[0], q[0]) || p[1] - q[1]).map((t) => t[2]);
export function minBy(arr, key) {
  let best, bk;
  for (const x of arr) { const k = key(x); if (bk === undefined || cmp(k, bk) < 0) { best = x; bk = k; } }
  if (bk === undefined) throw new Error("min() arg is an empty sequence");
  return best;
}
