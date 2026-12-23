import express, { Router } from "express";
import { listBlogs,
            feed,
            getBlog,
            uploadBlog,
            deleteBlog,
            updateBlog,
            findBlog,
            listDrafts
        } from "../controllers/blog.controller.js";
import { uploadPicture, getPicture } from "../controllers/picture.controller.js";
import {verifyJWT} from "../middleware/auth.middleware.js";
import { checkAuthStatus } from "../middleware/auth.middleware.js";
import { csrfProtection } from "../middleware/csrf.middleware.js";
const router = Router();
router.use(checkAuthStatus);


import { getAboutPage, getEditAboutPage, updateAboutPage } from "../controllers/page.controller.js";

//Get routes
router.get("/", listBlogs);
router.get("/feed.json", feed);
router.get("/pictures/:id", getPicture);
router.get("/create",verifyJWT, (req, res) => {
    res.render("write", { blog: null });
});
router.get("/update/:id",verifyJWT, findBlog);
router.get("/post/:id", getBlog);
router.get("/archive", (req, res) => res.redirect(301, "/"));
router.get("/drafts", verifyJWT, listDrafts);

router.get("/about", getAboutPage);
router.get("/edit-about", verifyJWT, getEditAboutPage);
router.post("/edit-about", verifyJWT, csrfProtection, updateAboutPage);
router.get("/contact", (req, res) => res.redirect(301, "/about#contact"));

//Post routes
router.post("/pictures", verifyJWT, csrfProtection, express.raw({ type: "image/*", limit: "4mb" }), uploadPicture);
router.post("/update/:id", verifyJWT, csrfProtection, updateBlog);
router.post("/createblog", verifyJWT, csrfProtection, uploadBlog);
router.post("/delete/:id", verifyJWT, csrfProtection, deleteBlog);

export default router;