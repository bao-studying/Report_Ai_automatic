// Thông báo nổi dùng chung: toast.success("..."), toast.error("..."), toast.info("...")
const listeners = new Set();
let nextId = 1;

function push(type, text, ms = 3200) {
  const item = { id: nextId++, type, text, ms };
  listeners.forEach((fn) => fn(item));
  return item.id;
}

export const toast = {
  success: (text, ms) => push("success", text, ms),
  error: (text, ms) => push("error", text, ms ?? 5000),
  info: (text, ms) => push("info", text, ms),
};

export function subscribeToast(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
