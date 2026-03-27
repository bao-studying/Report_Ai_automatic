const mongoose = require("mongoose");

const ReportSchema = new mongoose.Schema(
  {
    timestamp: { type: Date, default: Date.now, index: -1 },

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
          action_rating: { type: String, enum: ["Act", "Watch", "Ignore"] },
        },
      ],
    },
    rawArticles: [mongoose.Schema.Types.Mixed],
  },
  {
    timestamps: false,
    expireAfterSeconds: 30 * 24 * 60 * 60, // TTL 30 ngày
  },
);

ReportSchema.index({ timestamp: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model("Report", ReportSchema);
