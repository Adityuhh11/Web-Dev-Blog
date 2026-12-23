import asyncHandler from "../utils/asynchandler.js";
import { Picture } from "../model/picture.model.js";
import { imageType } from "../utils/print.js";

export const uploadPicture = asyncHandler(async (req, res) => {
    const type = imageType(req.body);
    if (!type) return res.status(400).json({ message: "That is not a picture we can print" });
    const picture = await Picture.create({ data: req.body, type });
    res.status(201).json({ src: `/pictures/${picture._id}` });
});

export const getPicture = asyncHandler(async (req, res, next) => {
    const picture = /^[0-9a-f]{24}$/.test(req.params.id) && await Picture.findById(req.params.id);
    if (!picture) return next();
    res.set("Cache-Control", "public, max-age=31536000, immutable").type(picture.type).send(picture.data);
});
