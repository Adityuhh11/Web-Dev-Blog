// One-off: gives the essays written before the redesign their print and readable link.
// node tools/cast.mjs           shows what would change
// node tools/cast.mjs --write   does it, on the database in MONGODB_URI
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Blog } from "../src/model/blog.model.js";
import { parsePrint } from "../src/utils/print.js";
dotenv.config({ quiet: true });

const CAST = {
    "69da76749b8c3b0c9ae9ff3a": ["original-thoughts", { src: "/prints/goya.webp", ink: "#f3e9d8", paper: "#100c0b", edge: "#e2512c", focus: [.45, .45], grey: .6, credit: "Print after Francisco de Goya, The Sleep of Reason Produces Monsters, 1799." }],
    "69bd9ac9de6d3fe7078d539f": ["the-original-neural-nets", { src: "/prints/neurons.webp", ink: "#1a0f1e", paper: "#f4eef0", edge: "#b82c71", focus: [.6, .5], grey: .5, credit: "Print after a photograph of Purkinje cells, the neurons of the cerebellum." }],
    "69b83bb6651dadfe6f680446": ["the-leverage-of-machines"],
    "695235dd20073e5218b85271": ["overthinking", { src: "/prints/cheetah.webp", ink: "#16100a", paper: "#efe6d2", edge: "#a84505", focus: [.52, .4], grey: .6, credit: "Print after a photograph of a cheetah in the shade." }],
    "695235dd20073e5218b8526e": ["the-inaction-trap"],
    "69522dd05186680319d41084": ["time", { src: "/prints/chess.webp", ink: "#1b0d10", paper: "#f3e6dc", edge: "#a3222f", focus: [.45, .3], grey: .5, credit: "Print after Albertus Pictor, Death Playing Chess, Täby church, about 1480." }],
    "69522c555186680319d4105c": ["dopamine", { src: "/prints/narcissus.webp", ink: "#e6f0ea", paper: "#07110f", edge: "#2fa58a", focus: [.5, .3], grey: .7, credit: "Print after Caravaggio, Narcissus, about 1597." }],
    "695229385186680319d4104b": ["beyond-the-surface", { src: "/prints/squid.webp", ink: "#dcecf5", paper: "#050d18", edge: "#3d8fd6", focus: [1, .1], grey: .5, credit: "Print after an engraving from Jules Verne, Twenty Thousand Leagues Under the Sea, 1870." }],
};

const write = process.argv.includes("--write");
await mongoose.connect(process.env.MONGODB_URI);
for (const [id, [slug, look]] of Object.entries(CAST)) {
    const blog = await Blog.findById(id).lean();
    if (!blog) { console.log("missing ", id, slug); continue; }
    const set = {};
    if (!blog.slug) set.slug = slug;
    if (!blog.print && look) set.print = parsePrint({ ...look, card: `/prints/cards/${slug}.png` });
    console.log(write ? "writing " : "would set", blog.title, "->", Object.keys(set).length ? [set.slug, set.print?.src].filter(Boolean).join(", ") : "nothing to do");
    // timestamps off: this is not an edit of the essay
    if (write && Object.keys(set).length) await Blog.updateOne({ _id: id }, { $set: set }, { timestamps: false });
}
await mongoose.disconnect();
