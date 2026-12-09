import { useEffect, useState } from "react";
import { CheckCircle, AlertTriangle, Info, X } from "lucide-react";
import { subscribeToast } from "../utils/toast";

const STYLE = {
  success: { icon: CheckCircle, color: "text-pos", border: "border-pos/40" },
  error: { icon: AlertTriangle, color: "text-neg", border: "border-neg/40" },
  info: { icon: Info, color: "text-info", border: "border-info/40" },
};

export default function ToastHost() {
  const [items, setItems] = useState([]);

  useEffect(
    () =>
      subscribeToast((item) => {
        setItems((prev) => [...prev.slice(-2), item]);
        setTimeout(
          () => setItems((prev) => prev.filter((t) => t.id !== item.id)),
          item.ms,
        );
      }),
    [],
  );

  return (
    <div
      aria-live="polite"
      className="fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-4 pointer-events-none bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6"
    >
      {items.map((t) => {
        const { icon: Icon, color, border } = STYLE[t.type] || STYLE.info;
        return (
          <div
            key={t.id}
            role={t.type === "error" ? "alert" : "status"}
            className={`toast-in pointer-events-auto w-full max-w-sm flex items-start gap-3 rounded-2xl border ${border} bg-raised px-4 py-3 shadow-[0_8px_30px_rgba(0,0,0,0.5)]`}
          >
            <Icon size={18} className={`${color} mt-0.5 shrink-0`} aria-hidden="true" />
            <p className="flex-1 text-sm text-text leading-snug">{t.text}</p>
            <button
              type="button"
              data-no-ripple
              aria-label="Đóng thông báo"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
              className="size-6 -mr-1 shrink-0 rounded-full flex items-center justify-center text-muted hover:text-text"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
