import {Blog} from "../model/blog.model.js";
import {Subscriber} from "../model/subscriber.model.js";
import {Picture} from "../model/picture.model.js";
import { parsePrint, slugify } from "../utils/print.js";
import asyncHandler from "../utils/asynchandler.js";
import sendEmail from "../utils/sendEmail.js";

const publishedFilter = {
    $or: [{ status: "published" }, { status: { $exists: false } }]
};

const isPublishing = (status) => status === "published";

const validateForPublish = ({ title, description, content }) => {
    if (!title?.trim() || !description?.trim() || !content?.trim()) {
        return "Please provide title, description, and content to publish";
    }
    return null;
};

const normalizeDraftFields = ({ title, description, content }) => ({
    title: title?.trim() || "Untitled draft",
    description: description?.trim() || "",
    content: content?.trim() || ""
});

const getIdString = (value) => {
    if (!value) return null;
    return (value._id ?? value).toString();
};

const isOwnerOrMasterKey = (blog, req) => {
    if (process.env.MASTER_API_KEY && req.headers["x-master-key"] === process.env.MASTER_API_KEY) return true;
    return getIdString(blog.owner) === getIdString(req.user);
};

const siteUrl = (req) => {
    const host = req.get("host");
    return `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}`;
};

const hrefOf = (blog) => `/post/${blog.slug || blog._id}`;
const dateOf = (blog) => blog.publishedAt || blog.createdAt;
const forView = (blog) => ({ ...blog, href: hrefOf(blog), date: dateOf(blog) });

const published = async () =>
    (await Blog.find(publishedFilter).select("-content").lean()).map(forView).sort((a, b) => b.date - a.date);

const freeSlug = async (wanted, blogId) => {
    const base = slugify(wanted);
    for (let n = 1; ; n++) {
        const slug = n === 1 ? base : `${base}-${n}`;
        if (!await Blog.exists({ _id: { $ne: blogId }, $or: [{ slug }, { oldSlugs: slug }] })) return slug;
    }
};

const readPrint = (req, res) => {
    try { return parsePrint(req.body.print); } catch (error) { res.status(400); throw error; }
};

const pictureIds = (print) => [print?.src, print?.card].map(s => /^\/pictures\/([0-9a-f]{24})$/.exec(s)?.[1]).filter(Boolean);
const dropPictures = (before, after) => {
    const kept = pictureIds(after), gone = pictureIds(before).filter(id => !kept.includes(id));
    return gone.length ? Picture.deleteMany({ _id: { $in: gone } }) : null;
};

const notFound = (res) => res.status(404).render("404");

const notifySubscribers = (blog, req) => {
    Subscriber.find({}).then(subscribers => {
        if (subscribers.length > 0) {
            const blogUrl = siteUrl(req) + hrefOf(blog);
            const subject = `New Blog Post: ${blog.title}`;
            const message = `Check out the new blog post: ${blog.title}\n\n${blog.description}\n\nRead more here: ${blogUrl}`;
            const htmlMessage = `<p>Check out the new blog post: <strong>${blog.title}</strong></p><p>${blog.description}</p><a href="${blogUrl}">Read more here</a>`;
            
            subscribers.forEach(sub => {
                sendEmail({
                    email: sub.email,
                    subject: subject,
                    message: message,
                    htmlMessage: htmlMessage
                }).catch(err => console.error("Email send error for", sub.email, err));
            });
        }
    }).catch(error => {
        console.error("Failed to fetch subscribers for email notification:", error);
    });
};

const uploadBlog = asyncHandler(async(req,res)=>{
    const { title, description, content, status = "published" } = req.body;

    if (isPublishing(status)) {
        const error = validateForPublish({ title, description, content });
        if (error) {
            res.status(400);
            throw new Error(error);
        }
    }

    const fields = isPublishing(status)
        ? { title: title.trim(), description: description.trim(), content: content.trim() }
        : normalizeDraftFields({ title, description, content });

    const print = readPrint(req, res);

    const newBlog = await Blog.create({
        ...fields,
        owner: req.user.id,
        status,
        ...(print && { print }),
        ...((isPublishing(status) || req.body.slug?.trim()) && { slug: await freeSlug(req.body.slug?.trim() || fields.title) }),
        ...(isPublishing(status) && { publishedAt: new Date() })
    });

    if (isPublishing(status)) {
        notifySubscribers(newBlog, req);
    }

    if (req.headers["x-master-key"]) {
        return res.status(201).json({ success: true, blogId: newBlog._id, status: newBlog.status });
    }

    if (isPublishing(status)) {
        return res.redirect(hrefOf(newBlog));
    }
    res.redirect("/drafts");
});

const deleteBlog = asyncHandler(async (req, res) => {
    const blogId = req.params.id;

    if (!blogId) {
        return notFound(res);
    }

    const blog = await Blog.findById(blogId);
    if (!blog) {
        return notFound(res);
    }

    if (!isOwnerOrMasterKey(blog, req)) {
        res.status(403);
        throw new Error("You are not authorized to delete this blog");
    }
    
    await Blog.findByIdAndDelete(blogId);
    await dropPictures(blog.print);
    return res.redirect("/drafts");
});

const listBlogs = asyncHandler(async (req, res) => {
    res.render("home", { blogs: await published(), site: siteUrl(req) });
});

// jsonfeed.org; the portfolio's Writing section reads this
const feed = asyncHandler(async (req, res) => {
    const site = siteUrl(req);
    res.set({ "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" }).json({
        version: "https://jsonfeed.org/version/1.1",
        title: "Blog by Adi",
        home_page_url: site,
        feed_url: `${site}/feed.json`,
        items: (await published()).map(b => ({
            id: String(b._id), url: site + b.href, title: b.title, summary: b.description, date_published: b.date
        }))
    });
});

const listDrafts = asyncHandler(async (req, res) => {
    const mine = (await Blog.find({ owner: req.user.id }).select("-content").sort({ updatedAt: -1 }).lean()).map(forView);
    res.render("drafts", {
        drafts: mine.filter(b => b.status === "draft"),
        live: mine.filter(b => b.status !== "draft").sort((a, b) => b.date - a.date)
    });
});

const getBlog = asyncHandler(async (req, res) => {
    const key = req.params.id;
    const blog = await Blog.findOne({
        $and: [publishedFilter, { $or: [{ slug: key }, { oldSlugs: key }, ...(/^[0-9a-f]{24}$/.test(key) ? [{ _id: key }] : [])] }]
    }).lean();
    if (!blog) return notFound(res);
    if (blog.slug && blog.slug !== key) return res.redirect(301, hrefOf(blog));
    res.render("post", { blog: forView(blog), site: siteUrl(req) });
});

const findBlog = asyncHandler(async (req, res) => {
    const blog = await Blog.findById(req.params.id).lean();
    if (!blog) return notFound(res);

    if (!isOwnerOrMasterKey(blog, req)) {
        res.status(403);
        throw new Error("You are not authorized to edit this blog");
    }
    res.render("write", { blog });
});

const updateBlog = asyncHandler(async(req,res)=>{
    const { title, description, content, status } = req.body;
    const blogId = req.params.id;

    const existingBlog = await Blog.findById(blogId);
    if (!existingBlog) {
        return notFound(res);
    }

    if (!isOwnerOrMasterKey(existingBlog, req)) {
        res.status(403);
        throw new Error("You are not authorized to update this blog");
    }

    const nextStatus = status || existingBlog.status;

    if (isPublishing(nextStatus)) {
        const error = validateForPublish({ title, description, content });
        if (error) {
            res.status(400);
            throw new Error(error);
        }
    }

    const fields = isPublishing(nextStatus)
        ? { title: title.trim(), description: description.trim(), content: content.trim() }
        : normalizeDraftFields({ title, description, content });

    const print = readPrint(req, res);
    const wasDraft = existingBlog.status === "draft";
    const changes = { ...fields, status: nextStatus };

    if (print) changes.print = print;
    if (print === null) changes.$unset = { print: 1 };

    // the link follows the title until it is public; after that it only changes when asked to, and the old one keeps working
    const wanted = req.body.slug?.trim();
    if (wanted ? slugify(wanted) !== existingBlog.slug : !existingBlog.slug && isPublishing(nextStatus)) {
        changes.slug = await freeSlug(wanted || fields.title, existingBlog._id);
        if (existingBlog.slug) changes.$addToSet = { oldSlugs: existingBlog.slug };
    }

    // posts from before publishedAt existed were announced when they were created
    const firstTime = wasDraft && !existingBlog.publishedAt;
    if (!existingBlog.publishedAt) {
        if (!wasDraft) changes.publishedAt = existingBlog.createdAt;
        else if (isPublishing(nextStatus)) changes.publishedAt = new Date();
    }

    const blog = await Blog.findByIdAndUpdate(blogId, changes, { new: true });
    if (print !== undefined) await dropPictures(existingBlog.print, print);

    if (firstTime && isPublishing(nextStatus)) {
        notifySubscribers(blog, req);
    }

    if (isPublishing(nextStatus)) {
        return res.redirect(hrefOf(blog));
    }
    res.redirect("/drafts");
});

export {
    listBlogs,
    feed,
    getBlog,
    findBlog,
    uploadBlog,
    deleteBlog,
    updateBlog,
    listDrafts
};
