import mongoose from "mongoose";

// Pictures live in the database because Render's disk is wiped on every deploy.
const pictureSchema = new mongoose.Schema({
    data: { type: Buffer, required: true },
    type: { type: String, required: true },
}, { timestamps: true });

export const Picture = mongoose.model("Picture", pictureSchema);
