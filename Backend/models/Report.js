const mongoose = require("mongoose");

const ReportSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, default: Date.now, index: -1 }, // ✅ Index để sort nhanh

    insights: {
      system_thinking: {
        market_sentiment_macro: String,
        hidden_signals: [String],
      },
      alpha_trends: [String],
      cashflow_blueprints: [
        {
          market_gap: String,
          lean_mvp_solution: String,
          monetization_engine: String,
          target_avatar: String,
          moat: String,
          execution_difficulty: Number,
        },
      ],
      news_x_ray: [
        {
          news_summary: String,
          tags: [String],
          action_rating: { type: String, enum: ["Act", "Watch", "Ignore"] }, // ✅ Validate enum
        },
      ],
    },

    rawArticles: [mongoose.Schema.Types.Mixed],
  },
  {
    timestamps: false, // Dùng field timestamp tự quản lý
    // ✅ TTL: Tự động xóa báo cáo sau 30 ngày để tránh DB phình to
    expireAfterSeconds: 30 * 24 * 60 * 60,
  },
);

// ✅ TTL index — MongoDB tự dọn document cũ hơn 30 ngày
ReportSchema.index({ timestamp: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model("Report", ReportSchema);
