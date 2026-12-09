import { useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";

/**
 * Danh sách mục thu gọn kiểu "Cài đặt" của Facebook:
 * mỗi mục là một hàng; bấm vào thì nội dung trượt sang từ bên phải,
 * có nút quay lại để trở về danh sách.
 *
 * sections: [{ id, icon, label, hint, content }]
 */
export default function DrillIn({ title, sections }) {
  const [openId, setOpenId] = useState(null);
  const open = sections.find((s) => s.id === openId);

  if (open) {
    return (
      <div key={open.id} className="slide-in-right">
        <div className="flex items-center gap-2 mb-4">
          <button
            type="button"
            autoFocus
            onClick={() => setOpenId(null)}
            aria-label="Quay lại"
            className="size-11 shrink-0 rounded-full flex items-center justify-center text-text hover:bg-raised transition-colors"
          >
            <ArrowLeft size={20} />
          </button>
          <h2 className="font-display text-xl font-bold text-text truncate">
            {open.label}
          </h2>
        </div>
        {open.content}
      </div>
    );
  }

  return (
    <div key="list" className="slide-in-left">
      {title && (
        <h2 className="font-display text-2xl font-bold text-text mb-4">
          {title}
        </h2>
      )}
      <ul className="space-y-2">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setOpenId(s.id)}
                className="w-full min-h-16 flex items-center gap-3 px-4 py-3 text-left bg-surface border border-line rounded-2xl hover:border-gold/40 active:bg-raised transition-colors"
              >
                <span className="size-10 shrink-0 rounded-xl bg-raised flex items-center justify-center text-gold">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-text">
                    {s.label}
                  </span>
                  {s.hint && (
                    <span className="block text-xs text-muted truncate mt-0.5">
                      {s.hint}
                    </span>
                  )}
                </span>
                <ChevronRight
                  size={18}
                  className="text-faint shrink-0"
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
