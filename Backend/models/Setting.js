const mongoose = require("mongoose");

const SettingSchema = new mongoose.Schema({
  _id: String,
  runTime: String,
});

module.exports = mongoose.model("Setting", SettingSchema);
