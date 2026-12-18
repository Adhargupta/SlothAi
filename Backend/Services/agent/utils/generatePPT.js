import pptxgen from "pptxgenjs"
import { randomInt } from "node:crypto"

/*
 * generatePPT(data) -> Buffer (.pptx)
 * buildPPT(data)    -> { buffer, design, slideCount }
 *
 * data = { title, subtitle, slides: [{ title, points: [] }] }
 *
 * Every call rolls a NEW design: palette, font pair, cover, title style, footer,
 * background motif, bullet marker, corner style and a different mix of slide
 * layouts. Pass data.design = { palette, cover, ... } to pin any part of it.
 */

const W = 13.333
const H = 7.5

const pick = (a) => a[randomInt(a.length)]
const chance = (p) => randomInt(1000) < p * 1000
const shuffle = (a) => {
    const r = [...a]
    for (let i = r.length - 1; i > 0; i--) {
        const j = randomInt(i + 1)
        ;[r[i], r[j]] = [r[j], r[i]]
    }
    return r
}

// ------------------------------------------------------------------ design pool

const PALETTES = [
    { name: "midnight", dark: true,  bg: "0F172A", panel: "1E293B", ink: "F8FAFC", muted: "94A3B8", accent: "38BDF8", accent2: "818CF8" },
    { name: "ember",    dark: true,  bg: "1C1917", panel: "292524", ink: "FAFAF9", muted: "A8A29E", accent: "F97316", accent2: "FACC15" },
    { name: "forest",   dark: true,  bg: "0B1F17", panel: "12332A", ink: "ECFDF5", muted: "9CC5B0", accent: "34D399", accent2: "A3E635" },
    { name: "grape",    dark: true,  bg: "1E1038", panel: "2D1B5A", ink: "F5F3FF", muted: "C4B5FD", accent: "A78BFA", accent2: "F472B6" },
    { name: "lagoon",   dark: true,  bg: "042F2E", panel: "134E4A", ink: "F0FDFA", muted: "8FCFC6", accent: "2DD4BF", accent2: "FB7185" },
    { name: "noir",     dark: true,  bg: "0A0A0A", panel: "171717", ink: "FAFAFA", muted: "A3A3A3", accent: "EF4444", accent2: "F5F5F5" },
    { name: "ivory",    dark: false, bg: "FAF7F2", panel: "FFFFFF", ink: "1F2937", muted: "6B7280", accent: "C2410C", accent2: "0F766E" },
    { name: "sky",      dark: false, bg: "F0F9FF", panel: "FFFFFF", ink: "0C4A6E", muted: "475569", accent: "0284C7", accent2: "F59E0B" },
    { name: "rose",     dark: false, bg: "FFF1F2", panel: "FFFFFF", ink: "4C0519", muted: "7F5360", accent: "E11D48", accent2: "7C3AED" },
    { name: "paper",    dark: false, bg: "FFFFFF", panel: "F4F4F5", ink: "09090B", muted: "71717A", accent: "09090B", accent2: "EF4444" },
    { name: "olive",    dark: false, bg: "EFEBDD", panel: "FBF9F1", ink: "2B2D1F", muted: "6B6B52", accent: "4D7C0F", accent2: "B45309" },
    { name: "royal",    dark: false, bg: "F8FAFC", panel: "FFFFFF", ink: "0F172A", muted: "64748B", accent: "1D4ED8", accent2: "CA8A04" },
]

// cw = average glyph width as a fraction of the font size (used to size text so it fits)
const FONTS = [
    { head: "Georgia",         body: "Calibri",      cw: 0.5 },
    { head: "Trebuchet MS",    body: "Calibri",      cw: 0.5 },
    { head: "Cambria",         body: "Arial",        cw: 0.54 },
    { head: "Arial",           body: "Arial",        cw: 0.54 },
    { head: "Century Gothic",  body: "Calibri",      cw: 0.5 },
    { head: "Garamond",        body: "Calibri",      cw: 0.5 },
    { head: "Tahoma",          body: "Tahoma",       cw: 0.54 },
    { head: "Palatino Linotype", body: "Arial",      cw: 0.54 },
]

const COVERS = ["split", "band", "frame", "circles", "stripe", "corner"]
const TITLE_STYLES = ["bar", "under", "eyebrow", "caps"]
const FOOTERS = ["num", "pill", "line"]
const MOTIFS = ["circles", "dots", "rail", "corner", "none"]
const MARKERS = ["dot", "square", "dash", "diamond"]
const LAYOUTS = ["list", "cards", "split", "numbered", "timeline", "spotlight"]
const CLOSINGS = ["solid", "minimal"]
const THANKS = ["Thank You", "Questions?", "Thanks for listening", "Let's talk"]

const luminance = (hex) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export const pickDesign = (override = {}) => {
    const palette = override.palette || pick(PALETTES)
    return {
        palette: { ...palette, onAccent: luminance(palette.accent) > 0.45 ? "111111" : "FFFFFF" },
        fonts: override.fonts || pick(FONTS),
        cover: override.cover || pick(COVERS),
        titleStyle: override.titleStyle || pick(TITLE_STYLES),
        footer: override.footer || pick(FOOTERS),
        motif: override.motif || pick(MOTIFS),
        marker: override.marker || pick(MARKERS),
        rounded: override.rounded ?? chance(0.5),
        closing: override.closing || pick(CLOSINGS),
        agenda: override.agenda ?? chance(0.5),
        layouts: override.layouts || null,
    }
}

// ------------------------------------------------------------------ text helpers

const clean = (s, max = 200) => {
    let t = String(s ?? "")
        .replace(/[*`]/g, "")
        .replace(/^\s*#+\s*/, "")
        .replace(/^\s*(?:[-•·]|\d{1,2}[.)])\s+/, "")
        .replace(/\s+/g, " ")
        .trim()
    if (t.length > max) t = t.slice(0, max - 1).trimEnd() + "…"
    return t
}

// how many lines does `text` need if one line holds `cpl` characters (greedy word wrap)
const lineCount = (text, cpl) => {
    let lines = 1
    let cur = 0
    for (const word of text.split(" ")) {
        const L = word.length
        if (cur === 0) cur = L
        else if (cur + 1 + L <= cpl) cur += 1 + L
        else { lines++; cur = L }
        while (cur > cpl) { lines++; cur -= cpl }
    }
    return lines
}

// biggest font size (pt) at which EVERY text fits inside a w x h inch box
const fitSize = (texts, w, h, max, min, cw, lh = 1.22) => {
    for (let s = max; s >= min; s--) {
        const cpl = Math.max(1, Math.floor((w * 72) / (s * cw)))
        const need = Math.max(...texts.map((t) => lineCount(t, cpl))) * s * lh / 72
        if (need <= h) return s
    }
    return min
}

// ------------------------------------------------------------------ drawing helpers

class Ctx {
    constructor(ppt, d, total) {
        this.ppt = ppt
        this.d = d
        this.p = d.palette
        this.f = d.fonts
        this.total = total
        this.S = ppt.ShapeType
    }
    rect(slide, x, y, w, h, color, opts = {}) {
        slide.addShape(this.S.rect, { x, y, w, h, fill: { color, transparency: opts.t ?? 0 }, line: { type: "none" }, ...(opts.extra || {}) })
    }
    card(slide, x, y, w, h, color, opts = {}) {
        const rounded = this.d.rounded
        slide.addShape(rounded ? this.S.roundRect : this.S.rect, {
            x, y, w, h,
            fill: { color, transparency: opts.t ?? 0 },
            line: opts.line ? { color: opts.line, width: 0.75 } : { type: "none" },
            ...(rounded ? { rectRadius: 0.12 } : {}),
            ...(opts.shadow && !this.p.dark ? { shadow: { type: "outer", color: "000000", blur: 6, offset: 2, angle: 90, opacity: 0.12 } } : {}),
        })
    }
    circle(slide, x, y, size, color, t = 0) {
        slide.addShape(this.S.ellipse, { x, y, w: size, h: size, fill: { color, transparency: t }, line: { type: "none" } })
    }
    text(slide, str, o) {
        slide.addText(str, { margin: 0, fit: "none", valign: "top", ...o })
    }
}

const drawMotif = (c, slide) => {
    const { p } = c
    switch (c.d.motif) {
        case "circles":
            c.circle(slide, W - 2.4, -2.2, 4.4, p.accent, p.dark ? 88 : 90)
            c.circle(slide, W - 1.1, -1.2, 2.2, p.accent2, p.dark ? 85 : 88)
            break
        case "dots":
            for (let r = 0; r < 3; r++)
                for (let k = 0; k < 5; k++)
                    c.circle(slide, W - 1.9 + k * 0.26, 0.4 + r * 0.26, 0.1, p.accent2, 35)
            break
        case "rail":
            c.rect(slide, 0.34, 0.7, 0.05, H - 1.4, p.accent, { t: 55 })
            break
        case "corner":
            slide.addShape(c.S.rtTriangle, { x: 0, y: 0, w: 1.0, h: 1.0, flipV: true, fill: { color: p.accent, transparency: 0 }, line: { type: "none" } })
            break
        default:
    }
}

// slide title; returns nothing, content always starts at y = 1.85
const drawTitle = (c, slide, title, idx) => {
    const { p, f, d } = c
    const style = d.titleStyle
    const x = style === "bar" ? 1.1 : 0.8
    const w = W - x - 1.9
    const upper = style === "caps"
    const str = upper ? title.toUpperCase() : title
    const size = fitSize([str], w, 0.95, upper ? 28 : 34, 20, f.cw + 0.08, 1.12)
    const y = style === "eyebrow" ? 0.78 : 0.55
    if (style === "bar") c.rect(slide, 0.8, 0.62, 0.09, 0.8, p.accent)
    if (style === "under") c.rect(slide, 0.8, 1.52, 1.1, 0.07, p.accent)
    if (style === "eyebrow")
        c.text(slide, `SECTION ${String(idx).padStart(2, "0")}`, { x: 0.8, y: 0.45, w: 4, h: 0.3, fontFace: f.body, fontSize: 12, bold: true, color: p.accent, charSpacing: 3 })
    c.text(slide, str, {
        x, y, w, h: 0.95, valign: style === "eyebrow" ? "top" : "middle",
        fontFace: f.head, fontSize: size, bold: true, color: p.ink, charSpacing: upper ? 2 : 0,
    })
}

const drawFooter = (c, slide, n, x0 = 0.8) => {
    const { p, f, d } = c
    const label = `${String(n).padStart(2, "0")} / ${String(c.total).padStart(2, "0")}`
    if (d.footer === "num") {
        c.text(slide, label, { x: W - 2.3, y: 6.95, w: 1.5, h: 0.3, align: "right", fontFace: f.body, fontSize: 12, color: p.muted })
    } else if (d.footer === "pill") {
        c.circle(slide, W - 1.25, 6.78, 0.5, p.accent)
        c.text(slide, String(n), { x: W - 1.25, y: 6.78, w: 0.5, h: 0.5, align: "center", valign: "middle", fontFace: f.head, fontSize: 13, bold: true, color: p.onAccent })
    } else {
        c.rect(slide, x0, 6.92, W - x0 - 0.8, 0.01, p.muted, { t: 60 })
        c.text(slide, c.shortTitle, { x: x0, y: 7.0, w: 7, h: 0.3, fontFace: f.body, fontSize: 11, color: p.muted })
        c.text(slide, label, { x: W - 2.3, y: 7.0, w: 1.5, h: 0.3, align: "right", fontFace: f.body, fontSize: 11, color: p.muted })
    }
}

const drawMarker = (c, slide, x, cy, color) => {
    const m = c.d.marker
    if (m === "dot") c.circle(slide, x, cy - 0.09, 0.18, color)
    else if (m === "square") c.rect(slide, x, cy - 0.09, 0.18, 0.18, color)
    else if (m === "dash") c.rect(slide, x, cy - 0.03, 0.3, 0.06, color)
    else slide.addShape(c.S.diamond, { x, y: cy - 0.12, w: 0.24, h: 0.24, fill: { color }, line: { type: "none" } })
}

// ------------------------------------------------------------------ slide layouts
// each takes (c, slide, points, area{x,y,w,h}, ctxInfo)

const layoutList = (c, slide, pts, a, numbered = false) => {
    const { p, f } = c
    const n = pts.length
    const slotH = Math.min(a.h / n, numbered ? 0.95 : 1.1)
    const y0 = a.y + (a.h - slotH * n) / 4
    const indent = numbered ? 1.35 : 0.55
    const size = fitSize(pts, a.w - indent, slotH - 0.14, numbered ? 24 : 26, 13, f.cw)
    pts.forEach((t, i) => {
        const y = y0 + i * slotH
        if (numbered)
            c.text(slide, String(i + 1).padStart(2, "0"), { x: a.x, y, w: 1.1, h: slotH, valign: "middle", fontFace: f.head, fontSize: Math.min(38, Math.max(26, size + 12)), bold: true, color: p.accent })
        else drawMarker(c, slide, a.x + 0.02, y + slotH / 2, i % 2 ? p.accent2 : p.accent)
        c.text(slide, t, { x: a.x + indent, y, w: a.w - indent, h: slotH, valign: "middle", fontFace: f.body, fontSize: size, color: p.ink })
        if (i < n - 1) c.rect(slide, a.x + indent, y + slotH, a.w - indent, 0.01, p.muted, { t: 75 })
    })
}

const layoutCards = (c, slide, pts, a) => {
    const { p, f } = c
    const n = pts.length
    const cols = n === 1 ? 1 : n === 3 || n >= 5 ? 3 : 2
    const rows = Math.ceil(n / cols)
    const gap = 0.3
    const cw = (a.w - gap * (cols - 1)) / cols
    const ch = Math.min((a.h - gap * (rows - 1)) / rows, 2.7)
    const y0 = a.y + (a.h - (ch * rows + gap * (rows - 1))) / 4
    const size = fitSize(pts, cw - 0.5, ch - 1.0, 23, 12, f.cw)
    const variant = c.cardVariant
    pts.forEach((t, i) => {
        const x = a.x + (i % cols) * (cw + gap)
        const y = y0 + Math.floor(i / cols) * (ch + gap)
        c.card(slide, x, y, cw, ch, p.panel, { line: p.dark ? null : "E5E7EB", shadow: true })
        if (variant === 0) c.rect(slide, x, y, cw, 0.08, i % 2 ? p.accent2 : p.accent)
        else c.rect(slide, x, y, 0.09, ch, i % 2 ? p.accent2 : p.accent)
        c.text(slide, String(i + 1).padStart(2, "0"), { x: x + 0.3, y: y + 0.25, w: 1.2, h: 0.45, fontFace: f.head, fontSize: 22, bold: true, color: i % 2 ? p.accent2 : p.accent })
        c.text(slide, t, { x: x + 0.3, y: y + 0.82, w: cw - 0.5, h: ch - 1.0, fontFace: f.body, fontSize: size, color: p.ink })
    })
}

const layoutTimeline = (c, slide, pts, a) => {
    const { p, f } = c
    const n = pts.length
    const slot = a.w / n
    const ly = a.y + a.h / 2
    const bw = Math.min(slot * 1.6, 3.7)
    const bh = a.h / 2 - 0.55
    const size = fitSize(pts, bw, bh, 21, 12, f.cw)
    c.rect(slide, a.x, ly - 0.025, a.w, 0.05, p.accent, { t: 45 })
    pts.forEach((t, i) => {
        const cx = a.x + slot * (i + 0.5)
        const up = i % 2 === 0
        const bx = Math.min(Math.max(cx - bw / 2, a.x), a.x + a.w - bw)
        c.rect(slide, cx - 0.01, up ? ly - 0.5 : ly + 0.2, 0.02, 0.3, p.muted, { t: 40 })
        c.circle(slide, cx - 0.2, ly - 0.2, 0.4, i % 2 ? p.accent2 : p.accent)
        c.text(slide, String(i + 1), { x: cx - 0.2, y: ly - 0.2, w: 0.4, h: 0.4, align: "center", valign: "middle", fontFace: f.head, fontSize: 14, bold: true, color: p.onAccent })
        c.text(slide, t, {
            x: bx, y: up ? ly - 0.55 - bh : ly + 0.55, w: bw, h: bh,
            align: "center", valign: up ? "bottom" : "top", fontFace: f.body, fontSize: size, color: p.ink,
        })
    })
}

const layoutSpotlight = (c, slide, pts, a) => {
    const { p, f } = c
    const [first, ...rest] = pts
    const lw = rest.length ? a.w * 0.54 : a.w
    c.text(slide, "“", { x: a.x, y: a.y - 0.35, w: 1.2, h: 1.2, fontFace: f.head, fontSize: 110, bold: true, color: p.accent })
    const size = fitSize([first], lw - 0.3, a.h - 1.2, 34, 18, f.cw + 0.06, 1.2)
    c.text(slide, first, { x: a.x, y: a.y + 0.85, w: lw - 0.3, h: a.h - 1.0, fontFace: f.head, fontSize: size, color: p.ink })
    if (!rest.length) return
    const m = rest.length
    const gap = 0.22
    const rx = a.x + lw + 0.2
    const rw = a.w - lw - 0.2
    const rh = Math.min((a.h - gap * (m - 1)) / m, 1.25)
    const ry0 = a.y + (a.h - (rh * m + gap * (m - 1))) / 3
    const rs = fitSize(rest, rw - 0.5, rh - 0.2, 18, 12, f.cw)
    rest.forEach((t, i) => {
        const y = ry0 + i * (rh + gap)
        c.card(slide, rx, y, rw, rh, p.panel, { line: p.dark ? null : "E5E7EB", shadow: true })
        c.rect(slide, rx, y, 0.09, rh, i % 2 ? p.accent : p.accent2)
        c.text(slide, t, { x: rx + 0.35, y, w: rw - 0.5, h: rh, valign: "middle", fontFace: f.body, fontSize: rs, color: p.ink })
    })
}

// layout that draws its own title inside a coloured side panel
const slideSplit = (c, slide, s, idx) => {
    const { p, f } = c
    const pw = 4.7
    c.rect(slide, 0, 0, pw, H, p.accent)
    c.circle(slide, -1.3, H - 2.6, 3.6, p.onAccent, 85)
    c.text(slide, String(idx).padStart(2, "0"), { x: 0.6, y: 0.6, w: 3.5, h: 1.6, fontFace: f.head, fontSize: 88, bold: true, color: p.onAccent, transparency: 45 })
    const size = fitSize([s.title], pw - 1.2, 2.8, 36, 20, f.cw + 0.08, 1.15)
    c.text(slide, s.title, { x: 0.6, y: 2.5, w: pw - 1.2, h: 2.8, fontFace: f.head, fontSize: size, bold: true, color: p.onAccent })
    c.rect(slide, 0.6, 5.5, 0.9, 0.07, p.onAccent)
    layoutList(c, slide, s.points, { x: pw + 0.8, y: 0.9, w: W - pw - 1.6, h: 5.7 })
    return pw + 0.8
}

// ------------------------------------------------------------------ cover + closing

const addCover = (c, ppt, data, today) => {
    const { p, f } = c
    const slide = ppt.addSlide()
    slide.background = { color: p.bg }
    const title = data.title
    const sub = data.subtitle
    const subSize = (w, h, max = 26) => fitSize([sub || " "], w, h, max, 14, f.cw)
    const brand = (x, color) => c.text(slide, "Made with SlothAI  ·  " + today, { x, y: 6.95, w: 6, h: 0.3, fontFace: f.body, fontSize: 12, color })

    switch (c.d.cover) {
        case "split": {
            c.rect(slide, 0, 0, 6.6, H, p.accent)
            c.circle(slide, -1.4, H - 3.0, 4.2, p.onAccent, 85)
            const s = fitSize([title], 5.2, 3.8, 56, 28, f.cw + 0.08, 1.1)
            c.text(slide, "PRESENTATION", { x: 0.8, y: 1.2, w: 5, h: 0.3, fontFace: f.body, fontSize: 13, bold: true, color: p.onAccent, charSpacing: 4 })
            c.text(slide, title, { x: 0.8, y: 1.8, w: 5.2, h: 3.8, fontFace: f.head, fontSize: s, bold: true, color: p.onAccent })
            c.rect(slide, 7.3, 3.15, 1.2, 0.08, p.accent)
            c.text(slide, sub, { x: 7.3, y: 3.5, w: 5.3, h: 1.8, fontFace: f.body, fontSize: subSize(5.3, 1.8, 28), color: p.ink })
            brand(7.3, p.muted)
            break
        }
        case "band": {
            c.rect(slide, 0, 0, W, 4.55, p.accent)
            c.circle(slide, W - 4.4, -1.6, 6.2, p.onAccent, 88)
            c.circle(slide, W - 6.4, 1.6, 3.4, p.onAccent, 92)
            const s = fitSize([title], 10.4, 3.0, 62, 30, f.cw + 0.08, 1.08)
            c.text(slide, title, { x: 0.9, y: 1.0, w: 10.4, h: 3.0, valign: "bottom", fontFace: f.head, fontSize: s, bold: true, color: p.onAccent })
            c.rect(slide, 0.9, 4.95, 1.3, 0.08, p.accent2)
            c.text(slide, sub, { x: 0.9, y: 5.25, w: 10.5, h: 1.2, fontFace: f.body, fontSize: subSize(10.5, 1.2), color: p.ink })
            brand(0.9, p.muted)
            break
        }
        case "frame": {
            slide.addShape(c.S.rect, { x: 0.5, y: 0.5, w: W - 1, h: H - 1, fill: { type: "none" }, line: { color: p.accent, width: 3 } })
            slide.addShape(c.S.rect, { x: 0.72, y: 0.72, w: W - 1.44, h: H - 1.44, fill: { type: "none" }, line: { color: p.muted, width: 0.75 } })
            const s = fitSize([title], W - 3.4, 2.4, 56, 28, f.cw + 0.08, 1.1)
            c.text(slide, title, { x: 1.7, y: 1.7, w: W - 3.4, h: 2.4, align: "center", valign: "middle", fontFace: f.head, fontSize: s, bold: true, color: p.ink })
            c.rect(slide, W / 2 - 0.6, 4.4, 1.2, 0.07, p.accent)
            c.text(slide, sub, { x: 2.2, y: 4.75, w: W - 4.4, h: 1.2, align: "center", fontFace: f.body, fontSize: subSize(W - 4.4, 1.2, 24), color: p.muted })
            c.text(slide, "Made with SlothAI  ·  " + today, { x: 1.7, y: 6.5, w: W - 3.4, h: 0.3, align: "center", fontFace: f.body, fontSize: 12, color: p.muted })
            break
        }
        case "circles": {
            c.circle(slide, 7.9, -1.3, 7.2, p.accent, 0)
            c.circle(slide, 9.6, 3.3, 5.0, p.accent2, 25)
            c.circle(slide, 7.2, 4.6, 2.2, p.panel, 0)
            const s = fitSize([title], 6.5, 3.0, 54, 28, f.cw + 0.08, 1.1)
            c.text(slide, title, { x: 0.9, y: 1.4, w: 6.5, h: 3.0, valign: "bottom", fontFace: f.head, fontSize: s, bold: true, color: p.ink })
            c.rect(slide, 0.9, 4.75, 1.2, 0.08, p.accent)
            c.text(slide, sub, { x: 0.9, y: 5.05, w: 6.2, h: 1.3, fontFace: f.body, fontSize: subSize(6.2, 1.3, 24), color: p.muted })
            brand(0.9, p.muted)
            break
        }
        case "stripe": {
            c.rect(slide, 0, 0, 0.4, H, p.accent)
            c.rect(slide, 0.55, 0, 0.14, H, p.accent2)
            c.rect(slide, 0.85, 0, 0.06, H, p.muted, { t: 40 })
            const up = title.toUpperCase()
            const s = fitSize([up], 10.8, 3.0, 54, 26, f.cw + 0.1, 1.1)
            c.text(slide, up, { x: 1.7, y: 1.6, w: 10.8, h: 3.0, valign: "bottom", fontFace: f.head, fontSize: s, bold: true, color: p.ink, charSpacing: 2 })
            c.rect(slide, 1.7, 4.95, 10.8, 0.015, p.muted, { t: 50 })
            c.text(slide, sub, { x: 1.7, y: 5.2, w: 10.5, h: 1.2, fontFace: f.body, fontSize: subSize(10.5, 1.2), color: p.accent })
            brand(1.7, p.muted)
            break
        }
        default: { // corner
            slide.addShape(c.S.rtTriangle, { x: W - 7.2, y: H - 7.2, w: 7.2, h: 7.2, flipH: true, fill: { color: p.accent2, transparency: 35 }, line: { type: "none" } })
            slide.addShape(c.S.rtTriangle, { x: W - 5.0, y: H - 5.0, w: 5.0, h: 5.0, flipH: true, fill: { color: p.accent }, line: { type: "none" } })
            const s = fitSize([title], 8.2, 2.8, 56, 28, f.cw + 0.08, 1.1)
            c.text(slide, title, { x: 0.9, y: 1.2, w: 8.2, h: 2.8, valign: "bottom", fontFace: f.head, fontSize: s, bold: true, color: p.ink })
            c.rect(slide, 0.9, 4.3, 1.2, 0.08, p.accent)
            c.text(slide, sub, { x: 0.9, y: 4.6, w: 6.2, h: 1.3, fontFace: f.body, fontSize: subSize(6.2, 1.3, 24), color: p.muted })
            brand(0.9, p.muted)
        }
    }
}

const addThankYou = (c, ppt, data) => {
    const { p, f, d } = c
    const slide = ppt.addSlide()
    const word = pick(THANKS)
    if (d.closing === "solid") {
        slide.background = { color: p.accent }
        c.circle(slide, -2, -2.4, 6, p.onAccent, 88)
        c.circle(slide, W - 4, H - 3.4, 6, p.onAccent, 90)
        c.text(slide, word, { x: 1, y: 2.3, w: W - 2, h: 1.8, align: "center", valign: "middle", fontFace: f.head, fontSize: 66, bold: true, color: p.onAccent })
        c.rect(slide, W / 2 - 0.6, 4.35, 1.2, 0.07, p.onAccent)
        c.text(slide, data.title, { x: 1.5, y: 4.7, w: W - 3, h: 0.9, align: "center", fontFace: f.body, fontSize: 20, color: p.onAccent })
    } else {
        slide.background = { color: p.bg }
        c.circle(slide, W - 4.6, -2.0, 6.0, p.accent, p.dark ? 82 : 85)
        c.circle(slide, -1.5, H - 3.0, 4.2, p.accent2, p.dark ? 82 : 85)
        c.text(slide, word, { x: 1, y: 2.3, w: W - 2, h: 1.8, align: "center", valign: "middle", fontFace: f.head, fontSize: 64, bold: true, color: p.ink })
        c.rect(slide, W / 2 - 0.6, 4.35, 1.2, 0.07, p.accent)
        c.text(slide, data.title, { x: 1.5, y: 4.7, w: W - 3, h: 0.9, align: "center", fontFace: f.body, fontSize: 20, color: p.muted })
    }
}

// ------------------------------------------------------------------ main

const normalise = (data) => {
    const title = clean(data?.title, 90) || "Presentation"
    const subtitle = clean(data?.subtitle, 140)
    const slides = (Array.isArray(data?.slides) ? data.slides : [])
        .slice(0, 12)
        .map((s) => ({
            title: clean(s?.title, 70) || "Untitled",
            points: (Array.isArray(s?.points) ? s.points : [])
                .map((x) => clean(x))
                .filter(Boolean)
                .slice(0, 6),
        }))
        .filter((s) => s.points.length > 0)
    return { title, subtitle, slides }
}

export const buildPPT = async (input = {}) => {
    const data = normalise(input)
    const d = pickDesign(input.design)
    const today = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })

    const ppt = new pptxgen()
    ppt.layout = "LAYOUT_WIDE"
    ppt.author = "SlothAI"
    ppt.company = "SlothAI"
    ppt.subject = data.subtitle || "SlothAI"
    ppt.title = data.title
    ppt.lang = "en-US"
    ppt.theme = { headFontFace: d.fonts.head, bodyFontFace: d.fonts.body }

    const showAgenda = d.agenda && data.slides.length >= 4
    const total = 1 + (showAgenda ? 1 : 0) + data.slides.length + 1
    const c = new Ctx(ppt, d, total)
    c.shortTitle = data.title.length > 60 ? data.title.slice(0, 59) + "…" : data.title
    c.cardVariant = randomInt(2)

    addCover(c, ppt, data, today)

    // a different layout every slide, never the same one twice in a row
    const pool = d.layouts?.length ? d.layouts : LAYOUTS
    let queue = []
    let last = null
    const nextLayout = (n) => {
        if (!queue.length) queue = shuffle(pool)
        if (queue[0] === last && queue.length > 1) queue.push(queue.shift())
        let l = queue.shift()
        // timeline needs room; keep it for 3+ points
        if (l === "timeline" && n < 3) l = "list"
        if (l === "spotlight" && n < 2) l = "list"
        last = l
        return l
    }

    let n = 1
    const addContent = (title, points, layout) => {
        n++
        const slide = ppt.addSlide()
        slide.background = { color: d.palette.bg }
        const area = { x: 0.8, y: 1.85, w: W - 1.6, h: 4.75 }
        let footX = 0.8
        if (layout === "split") {
            drawMotif(c, slide)
            footX = slideSplit(c, slide, { title, points }, n)
        } else {
            drawMotif(c, slide)
            drawTitle(c, slide, title, n)
            if (layout === "list") layoutList(c, slide, points, area)
            else if (layout === "numbered") layoutList(c, slide, points, area, true)
            else if (layout === "cards") layoutCards(c, slide, points, area)
            else if (layout === "timeline") layoutTimeline(c, slide, points, area)
            else layoutSpotlight(c, slide, points, area)
        }
        drawFooter(c, slide, n, footX)
    }

    if (showAgenda)
        addContent("Agenda", data.slides.map((s) => s.title), pick(["numbered", "cards"]))
    for (const s of data.slides) addContent(s.title, s.points, nextLayout(s.points.length))

    addThankYou(c, ppt, data)

    const buffer = await ppt.write({ outputType: "nodebuffer" })
    return {
        buffer: Buffer.from(buffer),
        slideCount: total,
        title: data.title,
        subtitle: data.subtitle,
        slides: data.slides,
        design: {
            name: d.palette.name,
            dark: d.palette.dark,
            bg: d.palette.bg, panel: d.palette.panel, ink: d.palette.ink, muted: d.palette.muted,
            accent: d.palette.accent, accent2: d.palette.accent2, onAccent: d.palette.onAccent,
            head: d.fonts.head, body: d.fonts.body,
            cover: d.cover, rounded: d.rounded,
        },
    }
}

export const generatePPT = async (data) => (await buildPPT(data)).buffer
