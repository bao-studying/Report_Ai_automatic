import { useCallback, useEffect, useState } from "react";
import {
  getAdminUsers,
  updateAdminUser,
  deleteAdminUser,
  getAdminConfig,
  saveAdminConfig,
  removeAdminConfig,
  sendTestEmail,
} from "../services/api";
import { Users, Lock } from "lucide-react";
import DrillIn from "./DrillIn";
import { toast } from "../utils/toast";

const LABELS = {
  NOTION_TOKEN: "Notion token (văn phòng)",
  NOTION_DATA_SOURCE_ID: "ID bảng Tasks trong Notion",
  GITHUB_TOKEN: "GitHub token chỉ đọc (văn phòng)",
  GEMINI_API_KEY: "Gemini API key",
  TAVILY_API_KEY: "Tavily API key",
  EXA_API_KEY: "Exa API key",
  SERPER_API_KEY: "Serper API key",
  BREVO_API_KEY: "Brevo API key (gửi email)",
  SENDER_EMAIL: "Email người gửi",
  ALLOWED_EMAILS: "Email được đăng ký (cách nhau dấu phẩy, * = tất cả)",
};
const SOURCE = { admin: "đặt trên web", env: "từ Render", none: "chưa có" };

const box = "bg-surface border border-line p-4 sm:p-6 rounded-2xl";
const btn =
  "min-h-10 rounded-lg border border-line text-text px-3.5 py-2 text-xs font-semibold hover:bg-raised transition-colors disabled:opacity-40";

const btnDanger = btn.replace("text-text", "text-neg");

// Thông báo nổi thay cho khung chữ cố định
const setMessage = (m) => {
  if (!m) return;
  if (m.error) toast.error(m.text);
  else toast.success(m.text);
};

const errText = (e) => e.response?.data?.error || "Không kết nối được máy chủ.";

function ConfigRow({ item, canEncrypt, onChanged, notify }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn, okText) => {
    setBusy(true);
    try {
      await fn();
      setValue("");
      notify({ text: okText });
      await onChanged();
    } catch (e) {
      notify({ error: true, text: errText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="py-3 border-b border-line/60 last:border-0">
      <div className="flex flex-wrap justify-between gap-2 mb-2">
        <span className="text-sm text-text">{LABELS[item.key]}</span>
        <span className="text-xs text-muted">
          {item.preview || "—"} · {SOURCE[item.source]}
        </span>
      </div>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveAdminConfig(item.key, value), "Đã lưu.");
        }}
      >
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          type={item.secret ? "password" : "text"}
          autoComplete="off"
          placeholder={item.secret ? "Dán key mới" : "Giá trị mới"}
          disabled={item.secret && !canEncrypt}
          className="flex-1 min-w-full sm:min-w-[200px] min-h-10 rounded-xl bg-raised border border-line text-text px-3 py-2 text-base sm:text-xs focus:outline-none focus:border-gold/60"
        />
        <button className={btn} disabled={busy || !value.trim()} aria-busy={busy}>
          Lưu
        </button>
        {item.source === "admin" && (
          <button
            type="button"
            className={btn}
            disabled={busy}
            onClick={() => run(() => removeAdminConfig(item.key), "Đã khôi phục giá trị từ Render.")}
          >
            Bỏ ghi đè
          </button>
        )}
      </form>
    </div>
  );
}

export default function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [config, setConfig] = useState({ canEncrypt: true, items: [] });

  const load = useCallback(async () => {
    try {
      const [u, c] = await Promise.all([getAdminUsers(), getAdminConfig()]);
      setUsers(u);
      setConfig(c);
    } catch (e) {
      setMessage({ error: true, text: errText(e) });
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([getAdminUsers(), getAdminConfig()])
      .then(([u, c]) => {
        if (!active) return;
        setUsers(u);
        setConfig(c);
      })
      .catch((e) => active && setMessage({ error: true, text: errText(e) }));
    return () => {
      active = false;
    };
  }, []);

  const [pending, setPending] = useState(null);

  const act = async (fn, okText, key) => {
    if (key) setPending(key);
    try {
      await fn();
      if (okText) setMessage({ text: okText });
      await load();
    } catch (e) {
      setMessage({ error: true, text: errText(e) });
    } finally {
      setPending(null);
    }
  };

  const toggleBot = (u) =>
    act(
      () => updateAdminUser(u.id, { canRunBot: !u.canRunBot }),
      u.canRunBot ? "Đã thu hồi quyền chạy bot." : "Đã cho phép chạy bot.",
      `bot-${u.id}`,
    );
  const toggleLock = (u) =>
    act(
      () => updateAdminUser(u.id, { disabled: !u.disabled }),
      u.disabled ? "Đã mở khóa tài khoản." : "Đã khóa tài khoản.",
      `lock-${u.id}`,
    );
  const removeUser = (u) => {
    if (window.confirm(`Xóa ${u.email} và TOÀN BỘ dữ liệu của họ?`)) {
      act(() => deleteAdminUser(u.id), "Đã xóa tài khoản.", `del-${u.id}`);
    }
  };

  const usersContent = (
    <div className={box}>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-muted tracking-wide text-[11px]">
              <tr>
                <th className="py-2 pr-3">Email</th>
                <th className="pr-3">Báo cáo</th>
                <th className="pr-3">Chạy bot</th>
                <th className="pr-3">Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-line/60">
                  <td className="py-2 pr-3 text-text">
                    {u.email}
                    {u.role === "admin" && <span className="ml-2 text-gold">admin</span>}
                  </td>
                  <td className="pr-3">{u.reports}</td>
                  {u.role === "admin" ? (
                    <td colSpan={3} className="text-muted">—</td>
                  ) : (
                    <>
                      <td className="pr-3">
                        <button
                          className={btn}
                          aria-busy={pending === `bot-${u.id}`}
                          onClick={() => toggleBot(u)}
                        >
                          {u.canRunBot ? "Đang cho phép" : "Chưa cho phép"}
                        </button>
                      </td>
                      <td className="pr-3">
                        <button
                          className={btn}
                          aria-busy={pending === `lock-${u.id}`}
                          onClick={() => toggleLock(u)}
                        >
                          {u.disabled ? "Đã khóa" : "Hoạt động"}
                        </button>
                      </td>
                      <td>
                        <button
                          className={btnDanger}
                          aria-busy={pending === `del-${u.id}`}
                          onClick={() => removeUser(u)}
                        >
                          Xóa
                        </button>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="md:hidden space-y-3">
          {users.map((u) => (
            <li key={u.id} className="bg-raised border border-line rounded-xl p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-text break-all">{u.email}</p>
                {u.role === "admin" && (
                  <span className="text-xs text-gold font-semibold shrink-0">admin</span>
                )}
              </div>
              <p className="text-xs text-muted mt-1">{u.reports} báo cáo</p>
              {u.role !== "admin" && (
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <button className={btn} aria-busy={pending === `bot-${u.id}`} onClick={() => toggleBot(u)}>
                    {u.canRunBot ? "Đang cho phép chạy bot" : "Chưa cho phép chạy bot"}
                  </button>
                  <button className={btn} aria-busy={pending === `lock-${u.id}`} onClick={() => toggleLock(u)}>
                    {u.disabled ? "Đã khóa" : "Hoạt động"}
                  </button>
                  <button className={`${btnDanger} col-span-2`} aria-busy={pending === `del-${u.id}`} onClick={() => removeUser(u)}>
                    Xóa tài khoản
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
    </div>
  );

  const configContent = (
    <div className={box}>
        <p className="text-xs text-muted mb-4">
          Key không bao giờ hiển thị đầy đủ. Giá trị đặt ở đây ghi đè biến trên Render.
        </p>
        {!config.canEncrypt && (
          <p className="text-xs text-warn mb-3">
            Thêm biến CONFIG_SECRET trên Render (chuỗi ngẫu nhiên dài) để lưu được API key tại đây.
          </p>
        )}
        {config.items.map((item) => (
          <ConfigRow key={item.key} item={item} canEncrypt={config.canEncrypt} onChanged={load} notify={setMessage} />
        ))}
        <button
          className={`${btn} mt-4`}
          aria-busy={pending === "mail"}
          onClick={() => act(async () => {
            const r = await sendTestEmail();
            setMessage({ text: `Đã gửi mail thử tới ${r.to}.` });
          }, undefined, "mail")}
        >
          Gửi mail thử cho tôi
        </button>
    </div>
  );

  const configured = config.items.filter((i) => i.source !== "none").length;

  return (
    <div className="max-w-3xl mx-auto space-y-4">

      <DrillIn
        title="Quản trị"
        sections={[
          {
            id: "users",
            icon: Users,
            label: "Tài khoản người dùng",
            hint: `${users.length} tài khoản`,
            content: usersContent,
          },
          {
            id: "config",
            icon: Lock,
            label: "API AI & Email",
            hint: config.items.length
              ? `${configured}/${config.items.length} mục đã cấu hình`
              : "Key và email gửi mã",
            content: configContent,
          },
        ]}
      />
    </div>
  );
}
