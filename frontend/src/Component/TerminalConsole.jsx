import React, { useEffect, useRef, useState } from "react";
import { Terminal, Cpu, Loader2 } from "lucide-react";

const TerminalConsole = ({ logs, isRunning, selectedReport }) => {
  const scrollRef = useRef(null);
  const [displayedLogs, setDisplayedLogs] = useState([]);

  // Typing effect cho từng log mới
  useEffect(() => {
    if (logs.length === 0) {
      setDisplayedLogs([]);
      return;
    }

    const newLog = logs[logs.length - 1];

    if (displayedLogs[displayedLogs.length - 1] !== newLog) {
      let i = 0;
      const typingInterval = setInterval(() => {
        setDisplayedLogs((prev) => {
          const updated = [...prev];
          if (updated.length === 0 || updated[updated.length - 1] !== newLog) {
            updated.push(newLog.slice(0, i));
          } else {
            updated[updated.length - 1] = newLog.slice(0, i);
          }
          return updated;
        });

        i++;
        if (i > newLog.length) {
          clearInterval(typingInterval);
          setDisplayedLogs((prev) => [...prev.slice(0, -1), newLog]); // thay bằng log đầy đủ
        }
      }, 12); // tốc độ gõ chữ (càng nhỏ càng nhanh)

      return () => clearInterval(typingInterval);
    }
  }, [logs]);

  // Auto scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [displayedLogs]);

  // Khi có báo cáo mới → hiển thị báo cáo đẹp giống printReport
  useEffect(() => {
    if (selectedReport && !isRunning) {
      const { insights } = selectedReport;
      if (!insights) return;

      const { system_thinking, alpha_trends, cashflow_blueprints, news_x_ray } =
        insights;

      const reportLines = [
        "╔══════════════════════════════════════════════════════════════╗",
        "║          📊 FINSIGHT AI — BÁO CÁO DÒNG TIỀN HOÀN TẤT         ║",
        "╚══════════════════════════════════════════════════════════════╝",
        "",
        "▸ TÂM LÝ VĨ MÔ",
        "──────────────────────────────────────────────────────────────",
        `  ${getSentimentEmoji(system_thinking?.market_sentiment_macro)}  ${system_thinking?.market_sentiment_macro || "Đang phân tích..."}`,
        "",
        "▸ TÍN HIỆU NGẦM",
        system_thinking?.hidden_signals
          ?.map((sig, i) => `  [${i + 1}] ${sig}`)
          .join("\n") || "",
        "",
        "🔥 TOP ALPHA TRENDS",
        "──────────────────────────────────────────────────────────────",
        ...(alpha_trends?.map((trend, i) => `  ${i + 1}. ${trend}`) || []),
        "",
        "💡 TOP CƠ HỘI DÒNG TIỀN",
        "──────────────────────────────────────────────────────────────",
        ...(cashflow_blueprints
          ?.slice(0, 3)
          .map(
            (bp, i) =>
              `  CƠ HỘI #${i + 1}\n` +
              `    • Giải pháp: ${bp.lean_mvp_solution}\n` +
              `    • Kiếm tiền: ${bp.monetization_engine}\n` +
              `    • Độ khó: ${bp.execution_difficulty}/10`,
          ) || []),
        "",
        "🔬 NEWS X-RAY",
        "──────────────────────────────────────────────────────────────",
        ...(news_x_ray
          ?.slice(0, 3)
          .map(
            (item, i) =>
              `  [${i + 1}] ${item.news_summary}\n` +
              `       Hành động: ${item.action_rating}`,
          ) || []),
        "",
        "══════════════════════════════════════════════════════════════",
      ];

      setDisplayedLogs((prev) => [...prev, ...reportLines]);
    }
  }, [selectedReport, isRunning]);

  const getSentimentEmoji = (sentiment = "") => {
    const s = sentiment.toLowerCase();
    if (s.includes("tích cực") || s.includes("hưng phấn")) return "🟢";
    if (s.includes("bi quan") || s.includes("tiêu cực")) return "🔴";
    if (s.includes("thận trọng")) return "🟡";
    return "⚪";
  };

  return (
    <div className="w-full bg-[#0a0a0a] border border-[#D4AF37]/30 rounded-2xl overflow-hidden shadow-2xl font-mono text-sm">
      {/* Header */}
      <div className="bg-[#111] px-5 py-3 border-b border-[#D4AF37]/20 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 bg-red-500 rounded-full"></div>
            <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
            <div className="w-3 h-3 bg-emerald-500 rounded-full"></div>
          </div>
          <Terminal size={18} className="text-[#D4AF37]" />
          <span className="text-[#D4AF37] font-bold tracking-widest">
            FINSIGHT AI LIVE TERMINAL
          </span>
        </div>
        <div className="text-xs text-gray-500">
          {new Date().toLocaleTimeString("vi-VN")}
        </div>
      </div>

      {/* Logs Area */}
      <div
        ref={scrollRef}
        className="h-[420px] overflow-y-auto p-6 space-y-1.5 bg-black/90 text-gray-300 scrollbar-thin scrollbar-thumb-[#D4AF37]/40"
      >
        {displayedLogs.length === 0 && !isRunning && (
          <div className="text-gray-600 italic">Chờ lệnh kích hoạt Bot...</div>
        )}

        {displayedLogs.map((line, index) => (
          <div key={index} className="leading-relaxed break-words">
            {line}
          </div>
        ))}

        {isRunning && (
          <div className="flex items-center gap-3 text-amber-400 pt-4 animate-pulse">
            <Loader2 size={18} className="animate-spin" />
            <span>Đang chạy pipeline phân tích thị trường...</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="bg-[#111] px-5 py-2.5 border-t border-[#D4AF37]/20 flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full ${isRunning ? "bg-amber-500 animate-ping" : "bg-emerald-500"}`}
          />
          <span className={isRunning ? "text-amber-400" : "text-emerald-400"}>
            {isRunning ? "PROCESSING" : "READY"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Cpu size={14} />
          <span>MERN + Socket.io + AI Engine</span>
        </div>
      </div>
    </div>
  );
};

export default TerminalConsole;
