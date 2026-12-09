// Phản hồi khi nhấn nút: gợn sóng tại điểm chạm + rung nhẹ trên điện thoại.
// Cài một lần ở main.jsx; áp dụng cho mọi <button> đang bật.
// Muốn tắt ở một nút: thêm thuộc tính data-no-ripple.
export function installPressFeedback() {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== undefined && e.button > 0) return;
      const el = e.target instanceof Element ? e.target.closest("button") : null;
      if (!el || el.disabled || el.hasAttribute("data-no-ripple")) return;

      navigator.vibrate?.(8);
      if (reduce?.matches) return;

      const rect = el.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 2.2;
      const ripple = document.createElement("span");
      ripple.className = "press-ripple";
      ripple.setAttribute("aria-hidden", "true");
      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;

      if (getComputedStyle(el).position === "static") {
        el.style.position = "relative";
      }
      el.style.overflow = "hidden";
      el.appendChild(ripple);
      ripple.addEventListener("animationend", () => ripple.remove(), {
        once: true,
      });
    },
    { passive: true },
  );
}
