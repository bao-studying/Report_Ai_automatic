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

const LABELS = {
  GEMINI_API_KEY: "Gemini API key",
  TAVILY_API_KEY: "Tavily API key",
  EXA_API_KEY: "Exa API key",
  SERPER_API_KEY: "Serper API key",
  BREVO_API_KEY: "Brevo API key (gửi email)",
  SENDER_EMAIL: "Email người gửi",
  ALLOWED_EMAILS: "Email được đăng ký (cách nhau dấu phẩy, * = tất cả)",
};
const SOURCE = { admin: "đặt trên web", env: "từ Render", none: "chưa có" };

const box = "bg-[#111] border border-white/10 p-6";
const btn =
  "border border-white/10 text-gray-300 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest hover:bg-white/10 transition-colors disabled:opacity-40";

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
    <div className="py-3 border-b border-white/5 last:border-0">
      <div className="flex flex-wrap justify-between gap-2 mb-2">
        <span className="text-xs text-white">{LABELS[item.key]}</span>
        <span className="text-[11px] text-gray-500">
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
          className="flex-1 min-w-[200px] bg-[#1a1a1a] border border-white/10 text-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#D4AF37]/50"
        />
        <button className={btn} disabled={busy || !value.trim()}>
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
  const [message, setMessage] = useState(null);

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

  const act = async (fn, okText) => {
    setMessage(null);
    try {
      await fn();
      if (okText) setMessage({ text: okText });
      await load();
    } catch (e) {
      setMessage({ error: true, text: errText(e) });
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {message && (
        <p role="alert" className={`text-xs ${message.error ? "text-red-400" : "text-emerald-400"}`}>
          {message.text}
        </p>
      )}

      <section className={box}>
        <h2 className="text-sm text-[#D4AF37] font-bold uppercase tracking-widest mb-4">
          Tài khoản ({users.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-gray-500 uppercase tracking-widest text-[10px]">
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
                <tr key={u.id} className="border-t border-white/5">
                  <td className="py-2 pr-3 text-white">
                    {u.email}
                    {u.role === "admin" && <span className="ml-2 text-[#D4AF37]">admin</span>}
                  </td>
                  <td className="pr-3">{u.reports}</td>
                  {u.role === "admin" ? (
                    <td colSpan={3} className="text-gray-500">—</td>
                  ) : (
                    <>
                      <td className="pr-3">
                        <button
                          className={btn}
                          onClick={() => act(() => updateAdminUser(u.id, { canRunBot: !u.canRunBot }))}
                        >
                          {u.canRunBot ? "Đang cho phép" : "Chưa cho phép"}
                        </button>
                      </td>
                      <td className="pr-3">
                        <button
                          className={btn}
                          onClick={() => act(() => updateAdminUser(u.id, { disabled: !u.disabled }))}
                        >
                          {u.disabled ? "Đã khóa" : "Hoạt động"}
                        </button>
                      </td>
                      <td>
                        <button
                          className={`${btn} text-red-400`}
                          onClick={() => {
                            if (window.confirm(`Xóa ${u.email} và TOÀN BỘ dữ liệu của họ?`)) {
                              act(() => deleteAdminUser(u.id), "Đã xóa tài khoản.");
                            }
                          }}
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
      </section>

      <section className={box}>
        <h2 className="text-sm text-[#D4AF37] font-bold uppercase tracking-widest mb-1">
          API AI &amp; Email
        </h2>
        <p className="text-[11px] text-gray-500 mb-4">
          Key không bao giờ hiển thị đầy đủ. Giá trị đặt ở đây ghi đè biến trên Render.
        </p>
        {!config.canEncrypt && (
          <p className="text-xs text-amber-400 mb-3">
            Thêm biến CONFIG_SECRET trên Render (chuỗi ngẫu nhiên dài) để lưu được API key tại đây.
          </p>
        )}
        {config.items.map((item) => (
          <ConfigRow key={item.key} item={item} canEncrypt={config.canEncrypt} onChanged={load} notify={setMessage} />
        ))}
        <button
          className={`${btn} mt-4`}
          onClick={() => act(async () => {
            const r = await sendTestEmail();
            setMessage({ text: `Đã gửi mail thử tới ${r.to}.` });
          })}
        >
          Gửi mail thử cho tôi
        </button>
      </section>
    </div>
  );
}
