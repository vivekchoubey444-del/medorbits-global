import mongoose from "mongoose";

const revisionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    summary: { type: String, default: "" },
    bodyMarkdown: { type: String, required: true },
    editedBy: { type: String, required: true },
    editedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const contentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 200
    },
    summary: {
      type: String,
      default: "",
      maxlength: 500
    },
    bodyMarkdown: {
      type: String,
      required: true,
      maxlength: 500000
    },
    category: {
      type: String,
      default: "General",
      trim: true,
      maxlength: 80
    },
    tags: {
      type: [String],
      default: []
    },
    seoTitle: {
      type: String,
      default: "",
      maxlength: 180
    },
    seoDescription: {
      type: String,
      default: "",
      maxlength: 320
    },
    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
      index: true
    },
    authorId: {
      type: String,
      required: true,
      index: true
    },
    lastEditedBy: {
      type: String,
      required: true
    },
    publishedAt: {
      type: Date,
      default: null,
      index: true
    },
    revisions: {
      type: [revisionSchema],
      default: []
    }
  },
  {
    timestamps: true,
    versionKey: "version",
    optimisticConcurrency: true,
    minimize: false
  }
);

contentSchema.index(
  { slug: 1 },
  { unique: true, name: "unique_publishing_slug" }
);

contentSchema.index({
  status: 1,
  publishedAt: -1
});

contentSchema.index({
  authorId: 1,
  updatedAt: -1
});

const PublishingContent =
  mongoose.models.PublishingContent ||
  mongoose.model("PublishingContent", contentSchema);

export default PublishingContent;
