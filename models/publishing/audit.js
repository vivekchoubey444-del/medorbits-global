import mongoose from "mongoose";

const auditSchema = new mongoose.Schema(
  {
    contentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PublishingContent",
      required: true,
      index: true
    },
    actorId: {
      type: String,
      required: true,
      index: true
    },
    action: {
      type: String,
      enum: [
        "created",
        "updated",
        "published",
        "unpublished",
        "archived"
      ],
      required: true
    },
    previousStatus: {
      type: String,
      default: null
    },
    newStatus: {
      type: String,
      default: null
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    requestId: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

auditSchema.index({ createdAt: -1 });

const PublishingAudit =
  mongoose.models.PublishingAudit ||
  mongoose.model("PublishingAudit", auditSchema);

export default PublishingAudit;
