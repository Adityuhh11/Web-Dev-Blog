import express from "express";
import cors from "cors";
import path from "path";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import dotenv from "dotenv";
import { attachCsrfToken, handleCsrfError } from "./src/middleware/csrf.middleware.js";
dotenv.config();

const app = express()
const __dirname = path.resolve();

app.use(helmet({
    contentSecurityPolicy: false,
}));
app.use(cors({
    origin: process.env.CORS_ORIGIN,
    credentials:true,
}))
app.use(cookieParser());
app.use(attachCsrfToken);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.set('views', path.join(__dirname, 'views'));
app.set("view engine", "ejs");
app.use(express.static(path.join(__dirname, 'public')));

// Make user login status available to all views
import { checkAuthStatus } from "./src/middleware/auth.middleware.js";
app.use(checkAuthStatus);

// BLOG ROUTES
import blogRouter from "./src/routes/blog.routes.js"
app.use("/", blogRouter);
// USER ROUTES
import userRouter from "./src/routes/user.routes.js"
app.use("/", userRouter);
// SUBSCRIBER ROUTES
import subscriberRouter from "./src/routes/subscriber.routes.js"
app.use("/", subscriberRouter);

app.use(handleCsrfError);

app.use((req, res) => res.status(404).render("404"));
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const code = res.statusCode >= 400 ? res.statusCode : err.name === "CastError" ? 404 : err.status || 500;
    const message = code < 500 ? err.message : "Something broke on this side. Please try again in a minute.";
    if (code >= 500) console.error(err);
    res.status(code);
    if (req.headers["x-master-key"] || req.is("image/*") || req.is("json")) return res.json({ success: false, message });
    if (code === 404) return res.render("404");
    res.render("404", { title: code < 500 ? "That did not work." : "Something broke.", message });
});

export default app;

