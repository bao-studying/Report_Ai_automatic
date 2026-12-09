import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  getReports,
  getReportDetail,
  getCredentials,
  getStatus,
  getMe,
  logout,
  triggerBotManual,
  updateBotSchedule,
  getApiBaseUrl,
} from "./services/api";
import AuthScreen from "./Component/AuthScreen";
import AdminPanel from "./Component/AdminPanel";
import DrillIn from "./Component/DrillIn";
import { toast } from "./utils/toast";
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
  Play,
  Save,
  RefreshCw,
  Menu,
  X,
  LogOut,
  User,
} from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const ensureArray = (v) => (Array.isArray(v) ? v : []);

const RATING_CONFIG = {
  Act: {
    color: "text-pos",
    bg: "bg-pos/10 border-pos/30",
    dot: "bg-pos shadow-[0_0_8px_var(--color-pos)]",
    icon: CheckCircle,
    label: "Hành động",
  },
  Watch: {
    color: "text-warn",
    bg: "bg-warn/10 border-warn/30",
    dot: "bg-warn",
    icon: Eye,
    label: "Theo dõi",
  },
  Ignore: {
    color: "text-muted",
    bg: "bg-raised border-line",
    dot: "bg-faint",
    icon: AlertTriangle,
    label: "Bỏ qua",
  },
};

function getSentimentStyle(s = "") {
  const t = s.toLowerCase();
  if (t.includes("tích cực") || t.includes("hưng phấn"))
    return {
      emoji: "🟢",
      color: "text-pos",
      border: "border-pos/40",
    };
  if (t.includes("bi quan") || t.includes("tiêu cực"))
    return { emoji: "🔴", color: "text-neg", border: "border-neg/40" };
  if (t.includes("thận trọng"))
    return {
      emoji: "🟡",
      color: "text-warn",
      border: "border-warn/40",
    };
  return { emoji: "⚪", color: "text-info", border: "border-info/40" };
}

const DATA_TABS = ["tong-quan", "co-hoi", "tin-hieu", "nguon-tin", "lich-su"];

// ─── Sub Components ───────────────────────────────────────────────────────────
function PageSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="skeleton h-24 rounded-2xl border border-line" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="skeleton h-48 rounded-2xl border border-line" />
        <div className="skeleton h-48 rounded-2xl border border-line" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="skeleton h-28 rounded-2xl border border-line" />
        <div className="skeleton h-28 rounded-2xl border border-line" />
        <div className="skeleton h-28 rounded-2xl border border-line" />
      </div>
    </div>
  );
}

function ArticleThumbnail({ src, alt, className = "" }) {
  const [imgSrc, setImgSrc] = useState(src);
  const [failed, setFailed] = useState(!src);

  if (failed || !imgSrc) {
    return (
      <div
        className={`flex items-center justify-center bg-raised border border-line/60 ${className}`}
      >
        <Newspaper size={24} className="text-gold/20" />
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
  const ref = useRef(null);

  // Trên mobile dải tab cuộn ngang: đưa tab đang chọn vào giữa màn hình
  useEffect(() => {
    if (!active || !ref.current) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    ref.current.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: reduce ? "auto" : "smooth",
    });
  }, [active]);

  return (
    <button
      ref={ref}
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`flex items-center gap-2 px-4 min-h-10 rounded-full text-sm font-semibold border transition-colors whitespace-nowrap shrink-0
        ${active ? "bg-gold/15 border-gold/50 text-gold" : "border-transparent text-muted hover:text-text hover:bg-raised"}`}
    >
      <Icon size={15} aria-hidden="true" />
      {label}
      {count !== undefined && (
        <span
          className={`text-[11px] min-w-5 text-center px-1.5 py-0.5 rounded-full font-bold ${active ? "bg-gold text-on-gold" : "bg-line text-muted"}`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function DifficultyBar({ value }) {
  const color =
    value <= 3 ? "bg-pos" : value <= 6 ? "bg-warn" : "bg-neg";
  return (
    <div className="flex items-center gap-2">
      <div className="flex gap-0.5 flex-1">
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 flex-1 rounded-sm transition-all ${i < value ? color : "bg-line"}`}
          />
        ))}
      </div>
      <span className="text-xs text-muted font-bold w-8 text-right">
        {value}/10
      </span>
    </div>
  );
}

function BlueprintCard({ bp, idx }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-surface border border-line hover:border-gold/40 transition-colors group rounded-2xl overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        className="w-full text-left p-4 sm:p-5 cursor-pointer flex items-start justify-between gap-3"
        onClick={() => setOpen(!open)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[11px] text-gold font-bold tracking-wide border border-gold/30 px-2 py-0.5 rounded-md">
              #{String(idx + 1).padStart(2, "0")}
            </span>
            <span className="text-[11px] text-muted font-semibold truncate">
              {bp.monetization_engine}
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-semibold text-text leading-snug group-hover:text-gold transition-colors line-clamp-3">
            {bp.lean_mvp_solution}
          </h3>
        </div>
        <ChevronRight
          size={16}
          className={`text-faint mt-1 flex-shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
        />
      </button>

      {open && (
        <div className="px-4 sm:px-5 pb-5 border-t border-line/60 pt-4 space-y-3">
          <div>
            <p className="text-[11px] text-gold font-bold tracking-wide mb-1">
              Khoảng trống thị trường
            </p>
            <p className="text-xs text-text leading-relaxed">
              {bp.market_gap}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-gold font-bold tracking-wide mb-1">
              Chân dung khách hàng
            </p>
            <p className="text-xs text-text leading-relaxed">
              {bp.target_avatar}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-gold font-bold tracking-wide mb-1">
              Hào kinh tế
            </p>
            <p className="text-xs text-text leading-relaxed">{bp.moat}</p>
          </div>
          <div>
            <p className="text-[11px] text-gold font-bold tracking-wide mb-1.5">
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
    <article className="bg-surface border border-line hover:border-gold/30 transition-all group flex flex-col overflow-hidden rounded-2xl">
      <div className="relative overflow-hidden">
        <ArticleThumbnail
          src={article.thumbnail}
          alt={article.title}
          className="h-48 w-full"
        />
      </div>

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-center gap-2 mb-2.5">
          <span className="text-[11px] text-gold bg-gold/10 border border-gold/20 px-2 py-0.5 rounded-md font-bold tracking-wide truncate max-w-[140px]">
            {article.source}
          </span>
          {article.date && (
            <span className="text-[11px] text-muted flex items-center gap-1">
              <Clock size={9} />
              {new Date(article.date).toLocaleDateString("vi-VN")}
            </span>
          )}
        </div>

        <h4 className="text-sm font-bold text-text leading-snug group-hover:text-gold transition-colors mb-2 line-clamp-3 flex-1">
          {article.title}
        </h4>

        <p className="text-xs text-muted leading-relaxed line-clamp-2 mb-3">
          {article.snippet}
        </p>

        <a
          href={article.link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-gold font-bold tracking-wide hover:text-text transition-colors self-start py-2 mt-auto"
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
      className="bg-ink border border-gold/30 rounded-2xl p-4 sm:p-5 h-72 sm:h-96 overflow-y-auto font-mono text-xs leading-relaxed text-pos scrollbar-thin scrollbar-thumb-gold/30"
    >
      {logs.length === 0 ? (
        <div className="text-muted italic flex items-center gap-2">
          <span className="text-gold">›</span>
          Chờ lệnh kích hoạt Bot...
        </div>
      ) : (
        logs.map((log, index) => (
          <div key={index} className="mb-1.5 break-words">
            <span className="text-gold mr-3 select-none">›</span>
            {log}
          </div>
        ))
      )}

      {isRunning && (
        <div className="flex items-center gap-2 text-warn mt-4 animate-pulse">
          <div className="w-2 h-2 bg-current rounded-full" />
          Bot đang chạy...
        </div>
      )}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [isAuth, setIsAuth] = useState(() => Boolean(getCredentials()));
  const [authMode, setAuthMode] = useState("login");
  const [me, setMe] = useState(null);
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("tong-quan");
  const [menuOpen, setMenuOpen] = useState(false);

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

      toast.success("Bot đã hoàn thành báo cáo mới.");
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
    getMe().then(setMe).catch(() => {});
    getStatus()
      .then((s) => s.runTime && setScheduleTime(s.runTime))
      .catch(() => {});
    return () => socket.disconnect();
  }, [isAuth, socket]);

  // ─── Load data ban đầu ─────────────────────────────────────────────────────
  useEffect(() => {
    if (isAuth) fetchData();
  }, [isAuth]);

  // ─── Menu 3 gạch: Esc để đóng, khóa cuộn nền khi đang mở ──────────────────
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [menuOpen]);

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
        setReports([]);
        setSelectedReport(null);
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
      toast.error("Không kích hoạt được Bot. Hãy thử lại.");
    } finally {
      setTriggerLoading(false);
    }
  };

  const handleSaveSchedule = async () => {
    setSaveScheduleLoading(true);
    try {
      await updateBotSchedule({ runTime: scheduleTime });
      toast.success(`Đã lưu: Bot chạy lúc ${scheduleTime} (giờ Việt Nam) mỗi ngày.`);
    } catch (error) {
      toast.error("Không lưu được lịch chạy. Hãy thử lại.");
    } finally {
      setSaveScheduleLoading(false);
    }
  };

  const handleSignOut = (nextMode) => {
    logout();
    setAuthMode(nextMode);
    setActiveTab("tong-quan");
    setMe(null);
    setReports([]);
    setSelectedReport(null);
    setLoading(true);
    setIsAuth(false);
  };

  // ── Loading & Auth ──
  if (!isAuth) {
    return (
      <AuthScreen initialMode={authMode} onLogin={() => setIsAuth(true)} />
    );
  }

  // Chỉ lần tải đầu mới hiện khung xương; các lần làm mới sau giữ nguyên nội dung
  const initialLoading = loading && !selectedReport;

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

  const MAIN_TABS = [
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
  ];

  // Hệ thống và Quản trị nằm trong menu 3 gạch (góc trên bên trái)
  const menuItems = [
    {
      id: "dieu-khien",
      label: "Hệ thống",
      hint: "Bot, lịch chạy, nhật ký, tài khoản",
      icon: Settings,
    },
    ...(me?.isAdmin
      ? [
          {
            id: "quan-tri",
            label: "Quản trị",
            hint: "Người dùng, API AI và email",
            icon: ShieldAlert,
          },
        ]
      : []),
  ];
  const menuActive = menuItems.some((m) => m.id === activeTab);

  const goTab = (id) => {
    setActiveTab(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-dvh bg-ink text-text font-sans pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-safe">
      {/* HEADER */}
      <header className="sticky top-0 z-50 bg-ink/95 backdrop-blur-md border-b border-gold/20 pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between gap-3 py-3 border-b border-line/60">
            <div className="flex items-center gap-1 shrink-0 -ml-2">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Mở menu"
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                className={`size-11 shrink-0 rounded-full flex items-center justify-center transition-colors ${menuActive ? "text-gold bg-gold/15" : "text-text hover:bg-raised"}`}
              >
                <Menu size={22} />
              </button>
              <div>
                <h1 className="font-display text-base sm:text-xl font-bold tracking-[0.12em] text-gold uppercase">
                  FinSight{" "}
                  <span className="font-normal italic text-text">AI</span>
                </h1>
                <p className="text-[11px] text-faint tracking-wide">
                  Daily Market Intelligence
                </p>
              </div>
            </div>
            <div className="text-right min-w-0">
              {selectedReport ? (
                <>
                  <div
                    className={`text-xs font-semibold ${sentiment.color} flex items-center gap-1.5 justify-end min-w-0`}
                  >
                    <span aria-hidden="true">{sentiment.emoji}</span>
                    <span className="truncate max-w-[30vw] sm:max-w-[240px]">
                      {systemThinking.market_sentiment_macro ||
                        "Đang phân tích..."}
                    </span>
                  </div>
                  <div className="text-[11px] text-faint mt-0.5">
                    <span className="sm:hidden">
                      {new Date(selectedReport.timestamp).toLocaleString(
                        "vi-VN",
                        {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        },
                      )}
                    </span>
                    <span className="hidden sm:inline">
                      {new Date(selectedReport.timestamp).toLocaleString(
                        "vi-VN",
                      )}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-xs font-semibold text-muted tracking-wide">
                  Chờ dữ liệu
                </div>
              )}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Điều hướng chính"
            className="hidden md:flex gap-1.5 py-2"
          >
            {MAIN_TABS.map((t) => (
              <TabBtn
                key={t.id}
                active={activeTab === t.id}
                onClick={() => goTab(t.id)}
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
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-0.5 overflow-hidden"
          >
            <div className="h-full w-full bg-gold/70 animate-[shimmer_1s_ease-in-out_infinite]" />
          </div>
        )}

        {/* Khung xương khi đang tải dữ liệu lần đầu (không còn màn hình xoay tròn) */}
        {initialLoading && DATA_TABS.includes(activeTab) && <PageSkeleton />}

        {/* TAB: ĐIỀU KHIỂN HỆ THỐNG (đã tích hợp TerminalConsole) */}
        {activeTab === "quan-tri" && me?.isAdmin && <AdminPanel />}

        {activeTab === "dieu-khien" && (
          <div className="max-w-2xl mx-auto space-y-4">
            {me && !me.canRunBot && (
              <p className="text-sm text-warn bg-surface border border-warn/30 p-4 rounded-xl">
                Tài khoản của bạn chưa được admin cho phép chạy bot. Bạn vẫn xem được báo cáo của mình.
              </p>
            )}
            <DrillIn
              title="Hệ thống"
              sections={[
                {
                  id: "bot",
                  icon: Play,
                  label: "Kích hoạt Bot",
                  hint: isBotRunning
                    ? "Bot đang chạy..."
                    : "Chạy quét và phân tích ngay",
                  content: (
                    <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5 space-y-4">
                      <p className="text-sm text-muted">
                        Ép buộc Bot chạy quét và phân tích ngay lập tức.
                      </p>
                      <button
                        onClick={handleTriggerBot}
                        disabled={triggerLoading || isBotRunning || me?.canRunBot === false}
                        aria-busy={triggerLoading || isBotRunning}
                        className="w-full min-h-11 rounded-xl bg-gold hover:bg-gold-hover text-on-gold font-semibold text-sm py-3 flex justify-center items-center gap-2 disabled:opacity-50 transition-colors"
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
                  ),
                },
                {
                  id: "schedule",
                  icon: Clock,
                  label: "Lịch chạy tự động",
                  hint: `Mỗi ngày lúc ${scheduleTime} (giờ Việt Nam)`,
                  content: (
                    <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5 space-y-4">
                      <p className="text-sm text-muted">
                        Chọn thời gian Bot tự động chạy mỗi ngày.
                      </p>
                      <div className="flex items-center gap-3">
                        <input
                          type="time"
                          value={scheduleTime}
                          onChange={(e) => setScheduleTime(e.target.value)}
                          className="flex-1 min-w-0 min-h-11 rounded-xl bg-raised border border-line text-text px-4 py-2 text-base sm:text-sm focus:outline-none focus:border-gold/60"
                        />
                        <button
                          onClick={handleSaveSchedule}
                          disabled={saveScheduleLoading}
                          aria-busy={saveScheduleLoading}
                          className="min-h-11 rounded-xl bg-raised hover:bg-line border border-line text-text font-semibold text-sm px-5 py-2.5 flex items-center gap-2 transition-colors disabled:opacity-50"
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
                  ),
                },
                {
                  id: "log",
                  icon: Activity,
                  label: "Nhật ký Bot",
                  hint: logs.length
                    ? `${logs.length} dòng nhật ký`
                    : "Chưa có hoạt động",
                  content: (
                    <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5">
                      <TerminalConsole logs={logs} isRunning={isBotRunning} />
                    </div>
                  ),
                },
                {
                  id: "account",
                  icon: User,
                  label: "Tài khoản",
                  hint: "Đổi mật khẩu, đăng xuất",
                  content: (
                    <div className="bg-surface border border-line rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:flex sm:flex-wrap gap-3">
                      <button
                        onClick={() => handleSignOut("reset")}
                        className="min-h-11 rounded-xl border border-gold/60 text-gold px-6 py-2.5 text-sm font-semibold hover:bg-gold hover:text-on-gold transition-colors"
                      >
                        Đổi mật khẩu
                      </button>
                      <button
                        onClick={() => handleSignOut("login")}
                        className="min-h-11 rounded-xl border border-line text-text px-6 py-2.5 text-sm font-semibold hover:bg-raised transition-colors"
                      >
                        Đăng xuất
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}

        {/* Empty State */}
        {!initialLoading &&
          !selectedReport &&
          activeTab !== "dieu-khien" &&
          activeTab !== "quan-tri" &&
          activeTab !== "lich-su" && (
            <div className="bg-surface border border-dashed border-line px-5 py-10 sm:p-12 text-center rounded-2xl">
              <ShieldAlert
                size={48}
                className="text-faint mb-4 opacity-50 mx-auto"
              />
              <h2 className="text-text font-bold tracking-wide mb-3">
                Chưa có dữ liệu phân tích
              </h2>
              <p className="text-muted max-w-md mx-auto">
                Hệ thống hiện chưa có báo cáo nào. Vui lòng vào tab{" "}
                <strong className="text-gold">Hệ thống</strong> để kích
                hoạt Bot.
              </p>
              <button
                onClick={() => setActiveTab("dieu-khien")}
                className="mt-6 min-h-11 rounded-xl border border-gold/60 text-gold px-8 py-2.5 text-sm font-semibold hover:bg-gold hover:text-on-gold transition-colors"
              >
                Mở Bảng Điều Khiển
              </button>
            </div>
          )}

        {/* TAB: TỔNG QUAN */}
        {!initialLoading && activeTab === "tong-quan" && selectedReport && (
          <div className="space-y-6">
            {/* Sentiment Macro */}
            <div
              className={`border ${sentiment.border} bg-surface p-4 sm:p-5 rounded-2xl relative overflow-hidden`}
            >
              <div className="absolute right-4 top-4 text-5xl opacity-10">
                {sentiment.emoji}
              </div>
              <p className="text-[11px] text-gold font-bold tracking-wide mb-2">
                Tâm lý thị trường vĩ mô
              </p>
              <p
                className={`font-display text-xl sm:text-2xl font-bold ${sentiment.color} leading-snug`}
              >
                {systemThinking.market_sentiment_macro || "Đang phân tích..."}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <div className="bg-surface border border-line p-4 sm:p-5 rounded-2xl">
                <h2 className="text-[11px] text-gold font-bold tracking-wide mb-4 flex items-center gap-2">
                  <Layers size={13} /> Tín hiệu ngầm
                </h2>
                <div className="space-y-3">
                  {hiddenSignals.map((sig, i) => (
                    <div
                      key={i}
                      className="flex gap-3 text-sm text-text leading-relaxed"
                    >
                      <span className="text-gold font-bold text-xs mt-0.5 flex-shrink-0">
                        [{i + 1}]
                      </span>
                      <span>{sig}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-surface border border-line p-4 sm:p-5 rounded-2xl">
                <h2 className="text-[11px] text-gold font-bold tracking-wide mb-4 flex items-center gap-2">
                  <TrendingUp size={13} /> Xu hướng Alpha
                </h2>
                <div className="space-y-2.5">
                  {alphaTrends.map((trend, i) => (
                    <div key={i} className="flex items-start gap-3 group">
                      <span className="text-gold font-bold text-xs bg-gold/10 border border-gold/20 px-2 py-0.5 rounded-md flex-shrink-0 mt-0.5">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <p className="text-sm text-text leading-relaxed">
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
                  <h2 className="text-[11px] text-gold font-bold tracking-wide flex items-center gap-2">
                    <Zap size={13} /> Cơ hội dòng tiền nổi bật
                  </h2>
                  <button
                    onClick={() => setActiveTab("co-hoi")}
                    className="min-h-10 -mr-2 px-2 rounded-lg text-xs text-muted hover:text-gold transition-colors tracking-wide font-semibold flex items-center gap-1"
                  >
                    Xem tất cả <ChevronRight size={12} />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {cashflowBPs.slice(0, 3).map((bp, i) => (
                    <div
                      key={i}
                      className="bg-surface border border-line hover:border-gold/40 p-4 rounded-2xl transition-colors"
                    >
                      <span className="text-[11px] text-gold font-bold tracking-wide">
                        Blueprint #{String(i + 1).padStart(2, "0")}
                      </span>
                      <p className="text-sm font-bold text-text mt-1.5 mb-2 line-clamp-2 leading-snug">
                        {bp.lean_mvp_solution}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-gold">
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
        {!initialLoading && activeTab === "co-hoi" && selectedReport && (
          <div className="space-y-3 max-w-3xl mx-auto">
            <p className="text-xs text-muted mb-4">
              Click vào từng card để xem chi tiết đầy đủ
            </p>
            {cashflowBPs.map((bp, i) => (
              <BlueprintCard key={i} bp={bp} idx={i} />
            ))}
          </div>
        )}

        {/* TAB: TÍN HIỆU */}
        {!initialLoading && activeTab === "tin-hieu" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {newsXray.map((news, i) => {
              const cfg =
                RATING_CONFIG[news.action_rating] || RATING_CONFIG.Watch;
              const RatingIcon = cfg.icon;
              return (
                <div
                  key={i}
                  className={`border ${cfg.bg} p-4 sm:p-5 space-y-3 rounded-2xl`}
                >
                  {news.thumbnail && (
                    <img
                      src={news.thumbnail}
                      className="w-full h-32 object-cover rounded-xl border border-line"
                      alt="news"
                    />
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`flex items-center gap-1.5 text-[11px] font-bold tracking-wide ${cfg.color}`}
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
                  <p className="text-sm font-bold text-text leading-snug">
                    {news.news_summary}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {ensureArray(news.tags).map((tag, j) => (
                      <span
                        key={j}
                        className="text-[11px] text-muted bg-raised border border-line px-2 py-0.5 rounded-md font-semibold"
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
        {!initialLoading && activeTab === "nguon-tin" && (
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
              <div className="text-center py-20 text-faint border border-dashed border-line rounded-2xl">
                <Newspaper size={32} className="mx-auto mb-3 opacity-30" />
                <p className="italic text-sm">Không có dữ liệu nguồn thô.</p>
              </div>
            )}
          </div>
        )}

        {/* TAB: LỊCH SỬ */}
        {!initialLoading && activeTab === "lich-su" && (
          <div className="max-w-lg mx-auto space-y-2">
            <p className="text-xs text-muted mb-4">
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
                  className={`w-full text-left p-4 min-h-14 rounded-2xl border transition-colors flex items-center justify-between gap-3
                    ${isActive ? "bg-gold/10 border-gold/50 shadow-[0_0_15px_rgba(212,175,55,0.1)]" : "bg-surface border-line hover:border-gold/30"}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-lg">{sStyle.emoji}</span>
                    <div>
                      <p
                        className={`text-xs font-bold ${isActive ? "text-gold" : "text-text"}`}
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
                      <p className="text-[11px] text-muted mt-0.5 line-clamp-1">
                        {report.sentiment}
                      </p>
                    </div>
                  </div>
                  <div className="text-[11px] text-faint">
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

      {/* THANH ĐIỀU HƯỚNG DƯỚI CÙNG (mobile) — chỉ icon, cố định */}
      <nav
        aria-label="Điều hướng chính"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-ink/95 backdrop-blur-md border-t border-line pb-[env(safe-area-inset-bottom)]"
      >
        <div role="tablist" className="grid grid-cols-5 max-w-lg mx-auto">
          {MAIN_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={t.label}
                title={t.label}
                onClick={() => goTab(t.id)}
                className={`relative h-14 flex items-center justify-center transition-colors ${active ? "text-gold" : "text-muted active:text-text"}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-0 h-0.5 w-10 rounded-full bg-gold transition-opacity ${active ? "opacity-100" : "opacity-0"}`}
                />
                <Icon
                  size={24}
                  strokeWidth={active ? 2.4 : 1.8}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </nav>

      {/* MENU 3 GẠCH — trượt từ trái, chứa Hệ thống / Quản trị */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[60]"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            type="button"
            aria-label="Đóng menu"
            onClick={() => setMenuOpen(false)}
            className="fade-in absolute inset-0 bg-black/60 cursor-default"
          />
          <aside className="drawer-in absolute inset-y-0 left-0 w-[86%] max-w-sm bg-surface border-r border-line flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-center justify-between px-4 h-14 border-b border-line/60">
              <span className="font-display text-lg font-bold tracking-[0.12em] text-gold uppercase">
                Menu
              </span>
              <button
                type="button"
                autoFocus
                onClick={() => setMenuOpen(false)}
                aria-label="Đóng menu"
                className="size-11 -mr-2 rounded-full flex items-center justify-center text-text hover:bg-raised transition-colors"
              >
                <X size={22} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {menuItems.map((m) => {
                const Icon = m.icon;
                const active = activeTab === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => goTab(m.id)}
                    className={`w-full min-h-16 flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors ${active ? "bg-gold/15" : "hover:bg-raised"}`}
                  >
                    <span
                      className={`size-11 shrink-0 rounded-full flex items-center justify-center ${active ? "bg-gold text-on-gold" : "bg-raised text-gold"}`}
                    >
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span
                        className={`block text-sm font-semibold ${active ? "text-gold" : "text-text"}`}
                      >
                        {m.label}
                      </span>
                      <span className="block text-xs text-muted truncate mt-0.5">
                        {m.hint}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="p-3 border-t border-line/60">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  handleSignOut("login");
                }}
                className="w-full min-h-12 flex items-center gap-3 px-3 rounded-xl text-sm font-semibold text-neg hover:bg-raised transition-colors"
              >
                <span className="size-11 shrink-0 rounded-full bg-raised flex items-center justify-center">
                  <LogOut size={20} aria-hidden="true" />
                </span>
                Đăng xuất
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
