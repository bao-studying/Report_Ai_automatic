import { useState } from "react";
import { Lock, RefreshCw } from "lucide-react";
import { loginUser, sendOtp, verifyOtp } from "../services/api";

const TITLES = {
  login: "Đăng nhập",
  register: "Đăng ký tài khoản",
  reset: "Đặt lại mật khẩu",
};

const inputClass =
  "w-full min-h-11 rounded-xl bg-raised border border-line text-text px-4 py-2.5 text-base sm:text-sm placeholder:text-faint focus:outline-none focus:border-gold/60 transition-colors";
const linkClass =
  "min-h-11 px-2 -mx-2 rounded-lg text-sm text-muted hover:text-gold transition-colors";

function Field({ label, ...props }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-muted tracking-wide mb-1.5">
        {label}
      </span>
      <input required className={inputClass} {...props} />
    </label>
  );
}

export default function AuthScreen({ initialMode = "login", onLogin }) {
  const [mode, setMode] = useState(initialMode);
  const [codeSent, setCodeSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [otp, setOtp] = useState("");
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const switchMode = (next) => {
    setMode(next);
    setCodeSent(false);
    setPassword("");
    setConfirm("");
    setOtp("");
    setMessage(null);
  };

  const run = async (action) => {
    setLoading(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      const text =
        mode === "login" && err.response?.status === 401
          ? "Sai tài khoản hoặc mật khẩu."
          : err.response?.data?.error || "Không kết nối được máy chủ.";
      setMessage({ error: true, text });
    } finally {
      setLoading(false);
    }
  };

  const requestCode = async () => {
    await sendOtp({ email, purpose: mode });
    setCodeSent(true);
    setOtp("");
    setMessage({ text: `Đã gửi mã đến ${email}. Mã có hiệu lực 5 phút.` });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    run(async () => {
      if (mode === "login") {
        await loginUser({ username: email.trim(), password, remember });
        onLogin();
        return;
      }
      if (!codeSent) return requestCode();
      if (password !== confirm) {
        setMessage({ error: true, text: "Hai mật khẩu chưa khớp." });
        return;
      }
      await verifyOtp({ email, purpose: mode, otp, password });
      const done = mode === "register" ? "Đăng ký" : "Đổi mật khẩu";
      switchMode("login");
      setMessage({ text: `${done} thành công. Hãy đăng nhập.` });
    });
  };

  const submitLabel =
    mode === "login"
      ? "Truy cập hệ thống"
      : codeSent
        ? "Xác nhận"
        : "Gửi mã xác thực";

  return (
    <div className="min-h-dvh bg-ink flex flex-col items-center justify-center font-sans px-4 py-8 pb-safe">
      <div className="w-full max-w-md bg-surface border border-gold/20 rounded-2xl p-5 sm:p-8 shadow-[0_0_30px_rgba(212,175,55,0.05)]">
        <div className="text-center mb-8">
          <Lock size={32} className="text-gold mx-auto mb-4" />
          <h1 className="font-display text-2xl font-bold tracking-[0.12em] text-gold uppercase">
            FinSight <span className="font-normal italic text-text">AI</span>
          </h1>
          <p className="text-sm text-muted mt-2">
            {TITLES[mode]}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Field
            label={mode === "login" ? "Email hoặc tài khoản" : "Gmail"}
            type={mode === "login" ? "text" : "email"}
            name="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={codeSent}
          />
          {codeSent && (
            <Field
              label="Mã xác thực (6 số)"
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            />
          )}
          {(mode === "login" || codeSent) && (
            <Field
              label={mode === "login" ? "Mật khẩu" : "Mật khẩu mới (từ 8 ký tự)"}
              type="password"
              name="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={mode === "login" ? undefined : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          {codeSent && (
            <Field
              label="Nhập lại mật khẩu"
              type="password"
              name="confirm"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          )}

          {mode === "login" && (
            <label className="flex items-center gap-2 min-h-11 text-sm text-muted cursor-pointer">
              <input
                type="checkbox"
                className="size-4 accent-gold"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Ghi nhớ đăng nhập 30 ngày
            </label>
          )}

          {message && (
            <p
              role="alert"
              className={`text-sm ${message.error ? "text-neg" : "text-pos"}`}
            >
              {message.text}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-11 rounded-xl bg-gold hover:bg-gold-hover text-on-gold font-semibold text-sm py-3 flex justify-center items-center gap-2 transition-colors disabled:opacity-50"
          >
            {loading ? <RefreshCw className="animate-spin" size={14} /> : submitLabel}
          </button>
        </form>

        <div className="flex justify-between mt-3 gap-3">
          {mode === "login" ? (
            <>
              <button type="button" className={linkClass} onClick={() => switchMode("register")}>
                Đăng ký
              </button>
              <button type="button" className={linkClass} onClick={() => switchMode("reset")}>
                Quên mật khẩu
              </button>
            </>
          ) : (
            <>
              <button type="button" className={linkClass} onClick={() => switchMode("login")}>
                Quay lại đăng nhập
              </button>
              {codeSent && (
                <button type="button" className={linkClass} disabled={loading} onClick={() => run(requestCode)}>
                  Gửi lại mã
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
