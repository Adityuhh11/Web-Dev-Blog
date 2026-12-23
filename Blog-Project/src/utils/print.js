// Pure helpers for essays: their print (picture + colours) and their readable link.
const HEX = /^#[0-9a-f]{6}$/i;
const SRC = /^\/(prints\/[\w-]+\.webp|pictures\/[0-9a-f]{24})$/;
const CARD = /^\/(prints\/cards\/[\w-]+\.png|pictures\/[0-9a-f]{24})$/;

const between = (v, lo, hi, fallback) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : fallback);

// undefined: nothing sent, leave the print alone. null: remove it. Otherwise a clean print, or an error for the reader.
export const parsePrint = (raw) => {
    if (raw === undefined) return undefined;
    if (raw === "" || raw === null) return null;
    let p = raw;
    if (typeof raw === "string") {
        try { p = JSON.parse(raw); } catch { throw new Error("The print could not be read"); }
    }
    if (!p || typeof p !== "object" || !SRC.test(p.src)) throw new Error("The print needs a picture");
    if (![p.ink, p.paper, p.edge].every((c) => HEX.test(c))) throw new Error("The print needs three colours");
    const low = between(p.low, 0, 0.9, 0);
    return {
        src: p.src, ink: p.ink, paper: p.paper, edge: p.edge,
        focus: [between(p.focus?.[0], 0, 1, 0.5), between(p.focus?.[1], 0, 1, 0.5)],
        zoom: between(p.zoom, 1, 3, 1),
        grey: between(p.grey, 0, 1, 0.5),
        low, high: Math.max(low + 0.05, between(p.high, 0, 1, 1)),
        credit: String(p.credit || "").trim().slice(0, 300),
        ...(CARD.test(p.card) && { card: p.card }),
    };
};

export const slugify = (text) =>
    String(text || "").normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase()
        .replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-+|-+$/g, "") || "essay";

// what the bytes really are, whatever the upload claims
export const imageType = (b) => {
    if (!Buffer.isBuffer(b) || b.length < 12) return null;
    if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
    if (b.readUInt32BE(0) === 0x89504e47) return "image/png";
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
    return null;
};
