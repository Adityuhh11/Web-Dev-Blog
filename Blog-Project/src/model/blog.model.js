import mongoose from "mongoose";
 
const blogSchema =  new mongoose.Schema({
    title:{
        type:String,
        index: true 
    },
    content:{
        type:String,
        default: ""
    },
    description:{
        type:String,
        index: true,
        default: ""
    }, 
    owner:{
        type: mongoose.Schema.Types.ObjectId,
        ref:"User"
    },
    status: {
        type: String,
        enum: ["draft", "published"],
        default: "published",
        index: true
    },
    // first time it went public; also remembers that subscribers were already told
    publishedAt: Date,
    slug: { type: String, unique: true, sparse: true },
    oldSlugs: { type: [String], default: undefined, index: true },
    // see src/utils/print.js for what a print holds
    print: { type: mongoose.Schema.Types.Mixed, default: undefined }
},{timestamps:true});

blogSchema.index({ title: "text", description: "text" });


export const Blog = mongoose.model("Blog", blogSchema)
// category:{
    //     type:String,
    //     required:true,
    // },
