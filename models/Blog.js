const mongoose = require("mongoose");

const blogSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 90 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  excerpt: { type: String, trim: true, maxlength: 180, default: "" },
  body: { type: String, required: true, trim: true, maxlength: 50000 },
  status: { type: String, enum: ["draft", "published"], required: true, default: "draft", index: true },
}, { timestamps: true });

blogSchema.index({ status: 1, updatedAt: -1 });

module.exports = mongoose.model("Blog", blogSchema);
