const mongoose = require("mongoose");

// Ghi chú trên bảng trắng trong văn phòng (một bảng chung cho admin)
const OfficeNoteSchema = new mongoose.Schema({ _id: String, text: String }, { timestamps: true });

module.exports = mongoose.model("OfficeNote", OfficeNoteSchema, "finsight_office_notes");
