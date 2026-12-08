import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  getReports,
  getReportDetail,
  loginUser,
  getCredentials,
  getStatus,
  logout,
  triggerBotManual,
  updateBotSchedule,
  getApiBaseUrl,
} from "./services/api";
import { io } from "socket.io-client";
import {
  TrendingUp,
  ShieldAlert,
  Zap,
  BookOpen,
  Newspaper,
  ExternalLink,
  Clock,
  Target,
  BarChart2,
  Eye,
  AlertTriangle,
  CheckCircle,
  ChevronRight,
  Activity,
  Layers,
  Settings,
  Lock,
  Play,
  Save,
  RefreshCw,
} from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const ensureArray = (v) => (Array.isArray(v) ? v : []);

const RATING_CONFIG = {
  Act: {
    color: "text-emerald-400",
    bg: "bg-emerald-400/10 border-emerald-400/30",
    dot: "bg-emerald-400 shadow-[0_0_8px_#34d399]",
    icon: CheckCircle,
    label: "Hành động",
  },
  Watch: {
    color: "text-amber-400",
    bg: "bg-amber-400/10 border-amber-400/30",
    dot: "bg-amber-400",
    icon: Eye,
    label: "Theo dõi",
  },
  Ignore: {
    color: "text-gray-500",
    bg: "bg-white/5 border-white/10",
    dot: "bg-gray-600",
    icon: AlertTriangle,
    label: "Bỏ qua",
  },
};

function getSentimentStyle(s = "") {
  const t = s.toLowerCase();
  if (t.includes("tích cực") || t.includes("hưng phấn"))
    return {
      emoji: "🟢",
      color: "text-emerald-400",
      border: "border-emerald-400/40",
    };
  if (t.includes("bi quan") || t.includes("tiêu cực"))
    return { emoji: "🔴", color: "text-red-400", border: "border-red-400/40" };
  if (t.includes("thận trọng"))
    return {
      emoji: "🟡",
      color: "text-amber-400",
      border: "border-amber-400/40",
    };
  return { emoji: "⚪", color: "text-blue-400", border: "border-blue-400/40" };
}

// ─── Sub Components ───────────────────────────────────────────────────────────
function ArticleThumbnail({ src, alt, className = "" }) {
  const [imgSrc, setImgSrc] = useState(src);
  const [failed, setFailed] = useState(!src);

  if (failed || !imgSrc) {
    return (
      <div
        className={`flex items-center justify-center bg-[#1a1a1a] border border-white/5 ${className}`}
      >
        <Newspaper size={24} className="text-[#D4AF37]/20" />
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={alt || "Article thumbnail"}
      className={`w-full object-cover ${className}`}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

function TabBtn({ active, onClick, icon: Icon, label, count }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-widest border-b-2 transition-all whitespace-nowrap
        ${active ? "border-[#D4AF37] text-[#D4AF37]" : "border-transparent text-gray-500 hover:text-gray-300 hover:border-gray-600"}`}
    >
      <Icon size={14} />
      {label}
      {count !== undefined && (
        <span
          className={`text-[10px] px-1.5 py-0.5 rounded-sm font-black ${active ? "bg-[#D4AF37] text-black" : "bg-white/10 text-gray-400"}`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function DifficultyBar({ value }) {
  const color =
    value <= 3 ? "bg-emerald-400" : value <= 6 ? "bg-amber-400" : "bg-red-400";
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-0.5 flex-1">
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-sm transition-all ${i < value ? color : "bg-white/10"}`}
          />
        ))}
      </div>
      <span className="text-[11px] text-gray-400 font-bold w-8 text-right">
        {value}/10
      </span>
    </div>
  );
}

function BlueprintCard({ bp, idx }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-[#111] border border-white/10 hover:border-[#D4AF37]/40 transition-all group">
      <div
        className="p-5 cursor-pointer flex items-start justify-between gap-3"
        onClick={() => setOpen(!open)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] text-[#D4AF37] font-black uppercase tracking-widest border border-[#D4AF37]/30 px-1.5 py-0.5">
              #{String(idx + 1).padStart(2, "0")}
            </span>
            <span className="text-[10px] text-gray-500 font-bold uppercase truncate">
              {bp.monetization_engine}
            </span>
          </div>
          <h3 className="text-sm font-bold text-white leading-snug group-hover:text-[#D4AF37] transition-colors line-clamp-2">
            {bp.lean_mvp_solution}
          </h3>
        </div>
        <ChevronRight
          size={16}
          className={`text-gray-600 mt-1 flex-shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
        />
      </div>

      {open && (
        <div className="px-5 pb-5 border-t border-white/5 pt-4 space-y-3">
          <div>
            <p className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest mb-1">
              Khoảng trống thị trường
            </p>
            <p className="text-xs text-gray-300 leading-relaxed">
              {bp.market_gap}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest mb-1">
              Chân dung khách hàng
            </p>
            <p className="text-xs text-gray-300 leading-relaxed">
              {bp.target_avatar}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest mb-1">
              Hào kinh tế
            </p>
            <p className="text-xs text-gray-300 leading-relaxed">{bp.moat}</p>
          </div>
          <div>
            <p className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest mb-1.5">
              Độ khó thực thi
            </p>
            <DifficultyBar value={bp.execution_difficulty} />
          </div>
        </div>
      )}
    </div>
  );
}

function ArticleCard({ article }) {
  return (
    <article className="bg-[#111] border border-white/8 hover:border-[#D4AF37]/30 transition-all group flex flex-col overflow-hidden rounded-lg">
      <div className="relative overflow-hidden">
        <ArticleThumbnail
          src={article.thumbnail}
          alt={article.title}
          className="h-48 w-full"
        />
      </div>

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-2 mb-2.5">
          <span className="text-[9px] text-[#D4AF37] bg-[#D4AF37]/10 border border-[#D4AF37]/20 px-1.5 py-0.5 font-black uppercase tracking-widest truncate max-w-[140px]">
            {article.source}
          </span>
          {article.date && (
            <span className="text-[9px] text-gray-500 flex items-center gap-1">
              <Clock size={9} />
              {new Date(article.date).toLocaleDateString("vi-VN")}
            </span>
          )}
        </div>

        <h4 className="text-[13px] font-bold text-white leading-snug group-hover:text-[#D4AF37] transition-colors mb-2 line-clamp-3 flex-1">
          {article.title}
        </h4>

        <p className="text-[11px] text-gray-500 leading-relaxed line-clamp-2 mb-3">
          {article.snippet}
        </p>

        <a
          href={article.link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest hover:text-white transition-colors self-start mt-auto"
        >
          Đọc bài gốc <ExternalLink size={10} />
        </a>
      </div>
    </article>
  );
}

// ─── Terminal Console (tích hợp từ code thứ 2) ───────────────────────────────
function TerminalConsole({ logs, isRunning }) {
  const terminalRef = useRef(null);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div
      ref={terminalRef}
      className="bg-black border border-[#D4AF37]/30 rounded-2xl p-5 h-96 overflow-y-auto font-mono text-xs leading-relaxed text-emerald-300/90 scrollbar-thin scrollbar-thumb-[#D4AF37]/30"
    >
      {logs.length === 0 ? (
        <div className="text-gray-500 italic flex items-center gap-2">
          <span className="text-[#D4AF37]">›</span>
          Chờ lệnh kích hoạt Bot...
        </div>
      ) : (
        logs.map((log, index) => (
          <div key={index} className="mb-1.5 break-words">
            <span className="text-[#D4AF37] mr-3 select-none">›</span>
            {log}
          </div>
        ))
      )}

      {isRunning && (
        <div className="flex items-center gap-2 text-amber-400 mt-4 animate-pulse">
          <div className="w-2 h-2 bg-current rounded-full" />
          Bot đang chạy...
        </div>
      )}
    </div>
  );
}

// ─── Login Screen ─────────────────────────────────────────────────────────────
function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await loginUser({ username, password });
      onLogin();
    } catch (err) {
      alert(
        err.response?.status === 401
          ? "Sai tài khoản hoặc mật khẩu."
          : "Không kết nối được máy chủ. Vui lòng thử lại.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center font-serif px-4">
      <div className="w-full max-w-md bg-[#111] border border-[#D4AF37]/20 p-8 shadow-[0_0_30px_rgba(212,175,55,0.05)]">
        <div className="text-center mb-8">
          <Lock size={32} className="text-[#D4AF37] mx-auto mb-4" />
          <h1 className="text-2xl font-bold tracking-[0.15em] text-[#D4AF37] uppercase">
            FinSight <span className="font-light italic text-white">AI</span>
          </h1>
          <p className="text-xs text-gray-500 uppercase tracking-widest mt-2">
            Hệ thống phân tích độc quyền
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
              Tài khoản
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="w-full bg-[#1a1a1a] border border-white/10 text-white px-4 py-2.5 text-sm focus:outline-none focus:border-[#D4AF37]/50 transition-colors"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">
              Mật khẩu
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full bg-[#1a1a1a] border border-white/10 text-white px-4 py-2.5 text-sm focus:outline-none focus:border-[#D4AF37]/50 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#D4AF37] hover:bg-[#C5A028] text-black font-bold uppercase tracking-widest text-xs py-3 mt-4 flex justify-center items-center gap-2 transition-colors disabled:opacity-50"
          >
            {loading ? (
              <RefreshCw className="animate-spin" size={14} />
            ) : (
              "Truy cập hệ thống"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [isAuth, setIsAuth] = useState(() => Boolean(getCredentials()));
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("tong-quan");

  const [logs, setLogs] = useState([]);
  const [isBotRunning, setIsBotRunning] = useState(false);

  // Control Panel States
  const [triggerLoading, setTriggerLoading] = useState(false);
  const [scheduleTime, setScheduleTime] = useState("06:00");
  const [saveScheduleLoading, setSaveScheduleLoading] = useState(false);
  // ─── Socket — cùng gốc API (VITE_API_URL, getApiBaseUrl) ─────────────────────
  const SOCKET_URL = getApiBaseUrl();
  console.log(`🔌 Connecting to Socket.IO: ${SOCKET_URL}`);

  const socket = useMemo(
    () =>
      io(SOCKET_URL, {
        autoConnect: false,
        auth: (cb) => {
          const c = getCredentials();
          cb({ user: c?.username, pass: c?.password });
        },
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        timeout: 15000,
        transports: ["websocket", "polling"],
      }),
    [SOCKET_URL],
  );
  // ─── Socket & Real-time (đã merge logic từ cả 2 code) ─────────────────────
  // ─── Socket & Real-time ───────────────────────────────────────────────────
  useEffect(() => {
    console.log(
      "%c🔌 Socket.IO đang kết nối...",
      "color:#D4AF37;font-weight:bold",
    );

    const handleConnect = () => {
      console.log(
        "%c✅ Socket.IO CONNECTED thành công!",
        "color:#22c55e;font-weight:bold",
      );
      setLogs((prev) => [...prev, "✅ Kết nối Socket.IO thành công"]);
    };

    const handleConnectError = (err) => {
      console.error("❌ Socket connection error:", err.message);
      setLogs((prev) => [...prev, `❌ Socket lỗi: ${err.message}`]);
    };

    const handleDisconnect = (reason) => {
      console.warn(`⚠️ Socket disconnected: ${reason}`);
    };

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectError);
    socket.on("disconnect", handleDisconnect);

    // Lắng nghe log từ Bot
    socket.on("bot-log", (msg) => {
      setLogs((prev) => [...prev, msg]);
      setIsBotRunning(true);
    });

    // Khi Bot hoàn thành
    socket.on("pipeline-finished", (newReport) => {
      console.log("%c📥 Nhận pipeline-finished từ server", "color:#D4AF37");

      setReports((prev) => [newReport, ...prev]);
      setIsBotRunning(false);

      setLogs((prev) => [
        ...prev,
        "✅ HỆ THỐNG HOÀN TẤT: Dữ liệu đã được cập nhật trên Dashboard.",
      ]);

      // Tự động reload full data để lấy chi tiết báo cáo mới
      fetchData();

      alert("🎉 Bot đã hoàn thành báo cáo mới!");
    });

    socket.on("pipeline-failed", ({ message }) => {
      setIsBotRunning(false);
      setLogs((prev) => [...prev, `❌ Bot chạy lỗi: ${message}`]);
    });

    // Cleanup
    return () => {
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectError);
      socket.off("disconnect", handleDisconnect);
      socket.off("bot-log");
      socket.off("pipeline-finished");
      socket.off("pipeline-failed");
    };
  }, []); // Không phụ thuộc vào fetchData để tránh loop

  // Chỉ mở socket sau khi đã đăng nhập
  useEffect(() => {
    if (!isAuth) return;
    socket.connect();
    getStatus()
      .then((s) => s.runTime && setScheduleTime(s.runTime))
      .catch(() => {});
    return () => socket.disconnect();
  }, [isAuth, socket]);

  // ─── Load data ban đầu ─────────────────────────────────────────────────────
  useEffect(() => {
    if (isAuth) fetchData();
  }, [isAuth]);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const list = ensureArray(await getReports());
      setReports(list);

      if (list.length > 0) {
        const firstReportId = list[0]._id || list[0].id;
        const detail = await getReportDetail(firstReportId);
        setSelectedReport(detail);
      } else {
        setSelectedReport(null);
      }
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
        setIsAuth(false);
        return;
      }
      setError("Không thể kết nối đến máy chủ API Database.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const switchReport = async (reportId) => {
    if (
      selectedReport &&
      (selectedReport._id === reportId || selectedReport.id === reportId)
    )
      return;

    try {
      setDetailLoading(true);
      const detail = await getReportDetail(reportId);
      setSelectedReport(detail);
    } catch (err) {
      console.error("Switch report error:", err);
    } finally {
      setDetailLoading(false);
    }
  };

  // ─── Handlers ──────────────────────────────────────────────────────────────
  const handleTriggerBot = async () => {
    if (!window.confirm("Bạn có chắc muốn kích hoạt Bot ngay bây giờ?")) return;

    setTriggerLoading(true);
    setLogs((prev) => [...prev, "🚀 Khởi tạo lệnh kích hoạt từ Client..."]);
    setIsBotRunning(true);

    try {
      await triggerBotManual();
      // Không alert vì sẽ nhận socket pipeline-finished
    } catch (error) {
      setLogs((prev) => [...prev, `❌ Lỗi kích hoạt: ${error.message}`]);
      setIsBotRunning(false);
      alert("Có lỗi xảy ra khi gọi Bot.");
    } finally {
      setTriggerLoading(false);
    }
  };

  const handleSaveSchedule = async () => {
    setSaveScheduleLoading(true);
    try {
      await updateBotSchedule({ runTime: scheduleTime });
      alert(
        `Đã lưu cấu hình: Bot sẽ tự động chạy vào lúc ${scheduleTime} (giờ Việt Nam) mỗi ngày.`,
      );
    } catch (error) {
      alert("Lỗi khi lưu cấu hình hẹn giờ.");
    } finally {
      setSaveScheduleLoading(false);
    }
  };

  // ── Loading & Auth ──
  if (!isAuth) return <LoginScreen onLogin={() => setIsAuth(true)} />;

  if (loading) {
    return (
      <div className="bg-[#0A0A0A] h-screen flex flex-col items-center justify-center font-serif">
        <div className="relative mb-6">
          <div className="w-16 h-16 border-2 border-[#D4AF37]/20 rounded-full" />
          <div className="w-16 h-16 border-t-2 border-[#D4AF37] rounded-full absolute top-0 left-0 animate-spin" />
        </div>
        <div className="text-[#D4AF37] tracking-[0.4em] text-lg uppercase font-bold animate-pulse">
          FinSight AI
        </div>
        <div className="text-gray-600 text-xs tracking-widest uppercase mt-2">
          Đang tải dữ liệu...
        </div>
      </div>
    );
  }

  // ── Data Extraction ──
  const insights = selectedReport?.insights || {};
  const systemThinking = insights?.system_thinking || {};
  const cashflowBPs = ensureArray(insights?.cashflow_blueprints);
  const newsXray = ensureArray(insights?.news_x_ray);
  const alphaTrends = ensureArray(insights?.alpha_trends);
  const rawArticles = ensureArray(selectedReport?.rawArticles);

  const sentiment = selectedReport
    ? getSentimentStyle(systemThinking.market_sentiment_macro)
    : getSentimentStyle("");

  const hiddenSignals = ensureArray(systemThinking.hidden_signals);

  const TABS = [
    { id: "tong-quan", label: "Tổng quan", icon: Activity, count: undefined },
    { id: "co-hoi", label: "Cơ hội", icon: Target, count: cashflowBPs.length },
    {
      id: "tin-hieu",
      label: "Tín hiệu",
      icon: BarChart2,
      count: newsXray.length,
    },
    {
      id: "nguon-tin",
      label: "Nguồn tin",
      icon: Newspaper,
      count: rawArticles.length,
    },
    { id: "lich-su", label: "Lịch sử", icon: BookOpen, count: reports.length },
    { id: "dieu-khien", label: "Hệ thống", icon: Settings, count: undefined },
  ];

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#E0E0E0] font-serif pb-20">
      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-[#0A0A0A]/95 backdrop-blur-md border-b border-[#D4AF37]/20">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between py-3 border-b border-white/5">
            <div>
              <h1 className="text-xl font-bold tracking-[0.15em] text-[#D4AF37] uppercase">
                FinSight{" "}
                <span className="font-light italic text-white">AI</span>
              </h1>
              <p className="text-[10px] text-gray-600 tracking-widest uppercase">
                Daily Market Intelligence
              </p>
            </div>
            <div className="text-right hidden sm:block">
              {selectedReport ? (
                <>
                  <div
                    className={`text-xs font-bold ${sentiment.color} flex items-center gap-1.5 justify-end`}
                  >
                    <span>{sentiment.emoji}</span>
                    <span className="hidden md:inline truncate max-w-[200px]">
                      {systemThinking.market_sentiment_macro ||
                        "Đang phân tích..."}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-600 mt-0.5">
                    {new Date(selectedReport.timestamp).toLocaleString("vi-VN")}
                  </div>
                </>
              ) : (
                <div className="text-xs font-bold text-gray-500 uppercase tracking-widest">
                  Hệ thống đang chờ dữ liệu
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-0 overflow-x-auto scrollbar-none -mb-px">
            {TABS.map((t) => (
              <TabBtn
                key={t.id}
                active={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                icon={t.icon}
                label={t.label}
                count={t.count}
              />
            ))}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 relative">
        {detailLoading && (
          <div className="absolute inset-0 bg-[#0A0A0A]/50 backdrop-blur-sm z-40 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-t-[#D4AF37] border-white/10 rounded-full animate-spin" />
          </div>
        )}

        {/* TAB: ĐIỀU KHIỂN HỆ THỐNG (đã tích hợp TerminalConsole) */}
        {activeTab === "dieu-khien" && (
          <div className="max-w-5xl mx-auto space-y-6">
            {/* Control Panel */}
            <div className="bg-[#111] border border-white/10 p-6 relative overflow-hidden">
              <div className="absolute right-0 top-0 opacity-5 pointer-events-none">
                <Settings size={150} />
              </div>
              <h2 className="text-sm text-[#D4AF37] font-bold uppercase tracking-widest mb-6 flex items-center gap-2">
                <Settings size={16} /> Bảng Điều Khiển Bot AI
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Trigger Manual */}
                <div className="space-y-4 bg-white/5 p-5 border border-white/5 rounded">
                  <h3 className="text-xs font-bold text-white uppercase tracking-widest">
                    Kích hoạt tức thì
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Ép buộc Bot chạy quét và phân tích ngay lập tức.
                  </p>
                  <button
                    onClick={handleTriggerBot}
                    disabled={triggerLoading || isBotRunning}
                    className="w-full bg-[#D4AF37] hover:bg-[#C5A028] text-black font-bold uppercase tracking-widest text-xs py-3 flex justify-center items-center gap-2 disabled:opacity-50 transition-colors"
                  >
                    {triggerLoading || isBotRunning ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <Play size={14} fill="currentColor" />
                    )}
                    {triggerLoading || isBotRunning
                      ? "Đang chạy Bot..."
                      : "Khởi chạy Bot ngay"}
                  </button>
                </div>

                {/* Schedule Setting */}
                <div className="space-y-4 bg-white/5 p-5 border border-white/5 rounded">
                  <h3 className="text-xs font-bold text-white uppercase tracking-widest">
                    Cấu hình tự động
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Chọn thời gian Bot tự động chạy mỗi ngày.
                  </p>
                  <div className="flex items-center gap-3">
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="flex-1 bg-[#1a1a1a] border border-white/10 text-white px-4 py-2 text-sm focus:outline-none focus:border-[#D4AF37]/50"
                    />
                    <button
                      onClick={handleSaveSchedule}
                      disabled={saveScheduleLoading}
                      className="bg-white/10 hover:bg-white/20 border border-white/10 text-white font-bold uppercase tracking-widest text-xs px-6 py-2.5 flex items-center gap-2 transition-colors"
                    >
                      {saveScheduleLoading ? (
                        <RefreshCw size={14} className="animate-spin" />
                      ) : (
                        <Save size={14} />
                      )}
                      Lưu
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Terminal Console (tích hợp trực tiếp từ code thứ 2) */}
            <div className="bg-[#111] border border-white/10 p-6">
              <h2 className="text-sm text-[#D4AF37] font-bold uppercase tracking-widest mb-4 flex items-center gap-2">
                <Activity size={16} /> Live Terminal Log
              </h2>
              <TerminalConsole
                logs={logs}
                isRunning={isBotRunning}
                selectedReport={selectedReport}
              />
            </div>
          </div>
        )}

        {/* Empty State */}
        {!selectedReport &&
          activeTab !== "dieu-khien" &&
          activeTab !== "lich-su" && (
            <div className="bg-[#111] border border-dashed border-white/20 p-12 text-center rounded">
              <ShieldAlert
                size={48}
                className="text-gray-600 mb-4 opacity-50 mx-auto"
              />
              <h2 className="text-white font-bold tracking-widest uppercase mb-3">
                Chưa có dữ liệu phân tích
              </h2>
              <p className="text-gray-500 max-w-md mx-auto">
                Hệ thống hiện chưa có báo cáo nào. Vui lòng vào tab{" "}
                <strong className="text-[#D4AF37]">HỆ THỐNG</strong> để kích
                hoạt Bot.
              </p>
              <button
                onClick={() => setActiveTab("dieu-khien")}
                className="mt-6 border border-[#D4AF37] text-[#D4AF37] px-8 py-2.5 text-xs font-bold uppercase tracking-widest hover:bg-[#D4AF37] hover:text-black transition-colors"
              >
                Mở Bảng Điều Khiển
              </button>
            </div>
          )}

        {/* TAB: TỔNG QUAN */}
        {activeTab === "tong-quan" && selectedReport && (
          <div className="space-y-6">
            {/* Sentiment Macro */}
            <div
              className={`border ${sentiment.border} bg-[#111] p-5 relative overflow-hidden`}
            >
              <div className="absolute right-4 top-4 text-5xl opacity-10">
                {sentiment.emoji}
              </div>
              <p className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest mb-2">
                Tâm lý thị trường vĩ mô
              </p>
              <p
                className={`text-lg font-bold ${sentiment.color} leading-snug`}
              >
                {systemThinking.market_sentiment_macro || "Đang phân tích..."}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#111] border border-white/10 p-5">
                <h2 className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Layers size={13} /> Tín hiệu ngầm
                </h2>
                <div className="space-y-3">
                  {hiddenSignals.map((sig, i) => (
                    <div
                      key={i}
                      className="flex gap-3 text-sm text-gray-300 leading-relaxed"
                    >
                      <span className="text-[#D4AF37] font-black text-xs mt-0.5 flex-shrink-0">
                        [{i + 1}]
                      </span>
                      <span>{sig}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#111] border border-white/10 p-5">
                <h2 className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest mb-4 flex items-center gap-2">
                  <TrendingUp size={13} /> Xu hướng Alpha
                </h2>
                <div className="space-y-2.5">
                  {alphaTrends.map((trend, i) => (
                    <div key={i} className="flex items-start gap-3 group">
                      <span className="text-[#D4AF37] font-black text-xs bg-[#D4AF37]/10 border border-[#D4AF37]/20 px-1.5 py-0.5 flex-shrink-0 mt-0.5">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <p className="text-sm text-gray-300 leading-relaxed">
                        {trend}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Preview Blueprints */}
            {cashflowBPs.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest flex items-center gap-2">
                    <Zap size={13} /> Cơ hội dòng tiền nổi bật
                  </h2>
                  <button
                    onClick={() => setActiveTab("co-hoi")}
                    className="text-[10px] text-gray-500 hover:text-[#D4AF37] transition-colors uppercase tracking-widest font-bold flex items-center gap-1"
                  >
                    Xem tất cả <ChevronRight size={12} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {cashflowBPs.slice(0, 3).map((bp, i) => (
                    <div
                      key={i}
                      className="bg-[#111] border border-white/10 hover:border-[#D4AF37]/30 p-4 transition-all"
                    >
                      <span className="text-[9px] text-[#D4AF37] font-black uppercase tracking-widest">
                        Blueprint #{String(i + 1).padStart(2, "0")}
                      </span>
                      <p className="text-sm font-bold text-white mt-1.5 mb-2 line-clamp-2 leading-snug">
                        {bp.lean_mvp_solution}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-[#D4AF37]">
                        <Zap size={10} />
                        <span className="truncate">
                          {bp.monetization_engine}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB: CƠ HỘI */}
        {activeTab === "co-hoi" && selectedReport && (
          <div className="space-y-3 max-w-3xl mx-auto">
            <p className="text-xs text-gray-500 mb-4">
              Click vào từng card để xem chi tiết đầy đủ
            </p>
            {cashflowBPs.map((bp, i) => (
              <BlueprintCard key={i} bp={bp} idx={i} />
            ))}
          </div>
        )}

        {/* TAB: TÍN HIỆU */}
        {activeTab === "tin-hieu" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {newsXray.map((news, i) => {
              const cfg =
                RATING_CONFIG[news.action_rating] || RATING_CONFIG.Watch;
              const RatingIcon = cfg.icon;
              return (
                <div
                  key={i}
                  className={`border ${cfg.bg} p-5 space-y-3 rounded`}
                >
                  {news.thumbnail && (
                    <img
                      src={news.thumbnail}
                      className="w-full h-32 object-cover rounded border border-white/10"
                      alt="news"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest ${cfg.color}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg.dot}`}
                      />
                      {cfg.label}
                    </div>
                    <RatingIcon
                      size={14}
                      className={`${cfg.color} flex-shrink-0`}
                    />
                  </div>
                  <p className="text-sm font-bold text-white leading-snug">
                    {news.news_summary}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ensureArray(news.tags).map((tag, j) => (
                      <span
                        key={j}
                        className="text-[9px] text-gray-400 bg-white/5 border border-white/10 px-1.5 py-0.5 font-bold uppercase"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB: NGUỒN TIN */}
        {activeTab === "nguon-tin" && (
          <div>
            {rawArticles.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {rawArticles.map((article, idx) => (
                  <ArticleCard
                    key={article._id || article.id || idx}
                    article={article}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-20 text-gray-600 border border-dashed border-gray-800 rounded">
                <Newspaper size={32} className="mx-auto mb-3 opacity-30" />
                <p className="italic text-sm">Không có dữ liệu nguồn thô.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB: LỊCH SỬ */}
        {activeTab === "lich-su" && (
          <div className="max-w-lg mx-auto space-y-2">
            <p className="text-xs text-gray-500 mb-4">
              {reports.length} báo cáo được lưu trữ
            </p>
            {reports.map((report) => {
              const currentId = selectedReport?._id || selectedReport?.id;
              const loopId = report._id || report.id;
              const isActive = currentId === loopId;
              const sStyle = getSentimentStyle(report.sentiment || "");

              return (
                <button
                  key={loopId}
                  onClick={() => switchReport(loopId)}
                  className={`w-full text-left p-4 border transition-all flex items-center justify-between gap-3
                    ${isActive ? "bg-[#D4AF37]/10 border-[#D4AF37]/50 shadow-[0_0_15px_rgba(212,175,55,0.1)]" : "bg-[#111] border-white/8 hover:border-[#D4AF37]/30"}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg">{sStyle.emoji}</span>
                    <div>
                      <p
                        className={`text-xs font-bold ${isActive ? "text-[#D4AF37]" : "text-white"}`}
                      >
                        {new Date(report.timestamp).toLocaleDateString(
                          "vi-VN",
                          {
                            weekday: "short",
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                          },
                        )}
                      </p>
                      <p className="text-[10px] text-gray-500 mt-0.5 line-clamp-1">
                        {report.sentiment}
                      </p>
                    </div>
                  </div>
                  <div className="text-[10px] text-gray-600">
                    {new Date(report.timestamp).toLocaleTimeString("vi-VN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
