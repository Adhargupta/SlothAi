import PDFDocument from 'pdfkit'
import { randomInt } from 'crypto'

// =====================================================================
//  Every call picks a RANDOM design, so two documents rarely look alike.
//  A design = palette + fonts + cover + heading style + bullet style
//             + 1 or 2 columns + footer style (+ text alignment).
//  You can force any part:  generatePDF({ ...data, design: { cover:'block', palette:'rose' } })
// =====================================================================

const BASE = { ink: '#111827', body: '#374151', muted: '#6B7280', line: '#E5E7EB' }

const PALETTES = {
    indigo:  { dark: '#0F172A', accent: '#4F46E5', soft: '#EEF2FF' },
    emerald: { dark: '#052E2B', accent: '#059669', soft: '#ECFDF5' },
    rose:    { dark: '#3B0A1D', accent: '#E11D48', soft: '#FFF1F2' },
    amber:   { dark: '#2B1A04', accent: '#D97706', soft: '#FFFBEB' },
    ocean:   { dark: '#082F49', accent: '#0284C7', soft: '#F0F9FF' },
    violet:  { dark: '#2E1065', accent: '#7C3AED', soft: '#F5F3FF' },
    teal:    { dark: '#042F2E', accent: '#0D9488', soft: '#F0FDFA' },
    slate:   { dark: '#18181B', accent: '#3F3F46', soft: '#F4F4F5' },
}

// only the built-in PDF fonts (no font files to ship)
const FONTS = {
    modern:  { head: 'Helvetica-Bold', body: 'Helvetica' },
    classic: { head: 'Times-Bold',     body: 'Times-Roman' },
    mixA:    { head: 'Times-Bold',     body: 'Helvetica' },
    mixB:    { head: 'Helvetica-Bold', body: 'Times-Roman' },
}

const OPTIONS = {
    palette: Object.keys(PALETTES),
    font:    Object.keys(FONTS),
    cover:   ['band', 'sidebar', 'centered', 'block', 'minimal'],
    heading: ['badge', 'bar', 'underline', 'bignum', 'tint'],
    bullet:  ['dot', 'square', 'dash', 'arrow', 'number'],
    columns: [1, 1, 2],                       // single column is twice as likely
    footer:  ['split', 'center', 'minimal', 'strip'],
}

// take the caller's choice if it is valid, otherwise pick randomly
const chooseDesign = (hint = {}, sectionCount = 0) => {
    const d = {}
    for (const [key, list] of Object.entries(OPTIONS)) {
        d[key] = list.includes(hint?.[key]) ? hint[key] : list[randomInt(list.length)]
    }
    if (sectionCount < 2) d.columns = 1
    // serif body text looks good justified
    d.align = FONTS[d.font].body.startsWith('Times') && d.columns === 1 && randomInt(2) ? 'justify' : 'left'
    return d
}

// Built-in PDF fonts only know Latin text: swap a few symbols, drop the rest (emoji etc.)
const clean = (text) =>
    String(text ?? '')
        .replace(/→/g, '->').replace(/←/g, '<-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/…/g, '...')
        .replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ–—‘’“”•]/g, '')
        .replace(/ {2,}/g, ' ')
        .trim()

const MARGIN = 50

// data = { title, subtitle, sections: [{ heading, points: [] }], design?: {...} }
// returns a Buffer with the finished PDF
export const generatePDF = async (data = {}) => {
    return new Promise((resolve, reject) => {
        const title = clean(data.title) || 'Untitled Document'
        const subtitle = clean(data.subtitle)
        const sections = (Array.isArray(data.sections) ? data.sections : []).map((s, i) => ({
            heading: clean(s?.heading) || `Section ${i + 1}`,
            points: (Array.isArray(s?.points) ? s.points : []).map(clean).filter(Boolean),
        }))

        const D = chooseDesign(data.design, sections.length)
        const P = { ...BASE, ...PALETTES[D.palette] }
        const F = FONTS[D.font]
        console.log('pdf design:', JSON.stringify(D))

        const doc = new PDFDocument({
            size: 'A4',
            margin: MARGIN,
            bufferPages: true,              // lets us add page numbers at the end
            info: { Author: 'SlothAI', Title: title, Creator: 'SlothAI' },
        })
        const chunks = []
        doc.on('data', (chunk) => chunks.push(chunk))
        doc.on('end', () => resolve(Buffer.concat(chunks)))
        doc.on('error', reject)

        try {
            const W = doc.page.width
            const H = doc.page.height
            const L = D.cover === 'sidebar' ? 76 : MARGIN        // left edge of the content
            const contentW = W - L - MARGIN
            const TOP = MARGIN
            const BOTTOM = H - MARGIN - 24                        // keep room for the footer
            const bodySize = (F.body.startsWith('Times') ? 11.5 : 11) - (D.columns === 2 ? 0.5 : 0)
            const lineGap = 3

            // ---------- tiny helpers ----------
            const textH = (str, width, font, size, extra = {}) => {
                doc.font(font).fontSize(size)
                return doc.heightOfString(str, { width, ...extra })
            }
            const fadedFill = (draw, opacity) => { doc.save(); doc.fillOpacity(opacity); draw(); doc.restore() }
            const dateText = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
            const brand = (x, y, color, extra = {}) =>
                doc.fillColor(color).font('Helvetica-Bold').fontSize(10)
                    .text('SLOTHAI', x, y, { characterSpacing: 2, lineBreak: false, ...extra })
            const dateLabel = (y, color) =>
                doc.fillColor(color).font('Helvetica').fontSize(9)
                    .text(dateText, L, y, { width: contentW, align: 'right', lineBreak: false })

            // the sidebar cover also draws a coloured strip on every page
            const pageDecor = () => { if (D.cover === 'sidebar') doc.rect(0, 0, 16, H).fill(P.accent) }
            doc.on('pageAdded', pageDecor)
            pageDecor()

            // ---------- COVERS: draw the title area, return the y where content starts ----------
            const covers = {
                // dark band across the top
                band() {
                    const titleH = textH(title, contentW, F.head, 26)
                    const subH = subtitle ? textH(subtitle, contentW, F.body, 12.5) : 0
                    const bandH = 52 + titleH + (subtitle ? subH + 12 : 0) + 34
                    doc.rect(0, 0, W, bandH).fill(P.dark)
                    doc.rect(0, bandH, W, 4).fill(P.accent)
                    brand(L, 26, P.accent); dateLabel(27, '#94A3B8')
                    doc.fillColor('#FFFFFF').font(F.head).fontSize(26).text(title, L, 52, { width: contentW })
                    if (subtitle) doc.fillColor('#CBD5E1').font(F.body).fontSize(12.5).text(subtitle, L, 52 + titleH + 12, { width: contentW })
                    return bandH + 36
                },
                // white page, big left-aligned title, coloured strip down the side
                sidebar() {
                    const titleH = textH(title, contentW, F.head, 30)
                    brand(L, 44, P.accent); dateLabel(45, P.muted)
                    doc.fillColor(P.ink).font(F.head).fontSize(30).text(title, L, 74, { width: contentW })
                    let y = 74 + titleH + 14
                    doc.rect(L, y, 56, 4).fill(P.accent)
                    y += 20
                    if (subtitle) {
                        doc.fillColor(P.muted).font(F.body).fontSize(13).text(subtitle, L, y, { width: contentW })
                        y += textH(subtitle, contentW, F.body, 13)
                    }
                    return y + 34
                },
                // everything centred, framed by thin lines
                centered() {
                    const titleH = textH(title, contentW, F.head, 28, { align: 'center' })
                    brand(L, 50, P.accent, { width: contentW, align: 'center' })
                    doc.rect(L, 74, contentW, 0.8).fill(P.line)
                    doc.fillColor(P.ink).font(F.head).fontSize(28).text(title, L, 96, { width: contentW, align: 'center' })
                    let y = 96 + titleH + 14
                    doc.rect(W / 2 - 30, y, 60, 3).fill(P.accent)
                    y += 20
                    if (subtitle) {
                        doc.fillColor(P.muted).font(F.body).fontSize(13).text(subtitle, L, y, { width: contentW, align: 'center' })
                        y += textH(subtitle, contentW, F.body, 13, { align: 'center' })
                    }
                    doc.rect(L, y + 22, contentW, 0.8).fill(P.line)
                    return y + 50
                },
                // tall colour block with the title anchored at the bottom (editorial look)
                block() {
                    const titleH = textH(title, contentW, F.head, 32)
                    const subH = subtitle ? textH(subtitle, contentW, F.body, 13) : 0
                    const blockH = Math.max(230, 100 + titleH + (subtitle ? subH + 14 : 0) + 36)
                    doc.rect(0, 0, W, blockH).fill(P.dark)
                    doc.save(); doc.rect(0, 0, W, blockH).clip()          // keep the circles inside the block
                    fadedFill(() => doc.circle(W - 60, 40, 130).fill(P.accent), 0.22)
                    fadedFill(() => doc.circle(W - 150, blockH, 70).fill(P.accent), 0.15)
                    doc.restore()
                    doc.rect(0, blockH, W, 5).fill(P.accent)
                    brand(L, 34, '#FFFFFF'); dateLabel(35, '#CBD5E1')
                    const titleY = blockH - 36 - (subtitle ? subH + 14 : 0) - titleH
                    doc.fillColor('#FFFFFF').font(F.head).fontSize(32).text(title, L, titleY, { width: contentW })
                    if (subtitle) doc.fillColor('#CBD5E1').font(F.body).fontSize(13).text(subtitle, L, titleY + titleH + 14, { width: contentW })
                    return blockH + 42
                },
                // no fill at all: small header line, large title, short accent bar
                minimal() {
                    const titleH = textH(title, contentW, F.head, 34)
                    brand(L, 40, P.accent); dateLabel(41, P.muted)
                    doc.rect(L, 62, contentW, 0.8).fill(P.line)
                    doc.fillColor(P.ink).font(F.head).fontSize(34).text(title, L, 90, { width: contentW })
                    let y = 90 + titleH + 14
                    doc.rect(L, y, 70, 5).fill(P.accent)
                    y += 24
                    if (subtitle) {
                        doc.fillColor(P.muted).font(F.body).fontSize(13).text(subtitle, L, y, { width: contentW })
                        y += textH(subtitle, contentW, F.body, 13)
                    }
                    return y + 34
                },
            }

            // ---------- HEADINGS: return the height used (dry = only measure, draw nothing) ----------
            const headings = {
                badge(i, text, x, y, w, dry) {                     // numbered circle + divider line
                    const th = textH(text, w - 32, F.head, 15)
                    const h = Math.max(22, th + 8)
                    if (!dry) {
                        doc.circle(x + 11, y + 11, 11).fill(P.accent)
                        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(10).text(String(i + 1), x, y + 7, { width: 22, align: 'center', lineBreak: false })
                        doc.fillColor(P.ink).font(F.head).fontSize(15).text(text, x + 32, y + 4, { width: w - 32 })
                        doc.rect(x, y + h + 6, w, 0.8).fill(P.line)
                    }
                    return h + 6 + 14
                },
                bar(i, text, x, y, w, dry) {                       // thick coloured bar on the left
                    const th = textH(text, w - 16, F.head, 16)
                    if (!dry) {
                        doc.rect(x, y, 4, th + 4).fill(P.accent)
                        doc.fillColor(P.ink).font(F.head).fontSize(16).text(text, x + 14, y + 2, { width: w - 16 })
                    }
                    return th + 4 + 14
                },
                underline(i, text, x, y, w, dry) {                 // heading + underline with an accent tab
                    const th = textH(text, w, F.head, 17)
                    if (!dry) {
                        doc.fillColor(P.ink).font(F.head).fontSize(17).text(text, x, y, { width: w })
                        doc.rect(x, y + th + 6, w, 1).fill(P.line)
                        doc.rect(x, y + th + 5, 48, 3).fill(P.accent)
                    }
                    return th + 6 + 3 + 14
                },
                bignum(i, text, x, y, w, dry) {                    // big faded "01" beside the heading
                    const numW = 48
                    const th = textH(text, w - numW, F.head, 15)
                    const h = Math.max(th, 28)
                    if (!dry) {
                        fadedFill(() => doc.fillColor(P.accent).font(F.head).fontSize(30)
                            .text(String(i + 1).padStart(2, '0'), x, y - 3, { width: numW, lineBreak: false }), 0.4)
                        doc.fillColor(P.ink).font(F.head).fontSize(15).text(text, x + numW, y + (h - th) / 2 + 1, { width: w - numW })
                    }
                    return h + 12
                },
                tint(i, text, x, y, w, dry) {                      // heading on a soft coloured strip
                    const pad = 9
                    const th = textH(text, w - pad * 2 - 8, F.head, 14)
                    const h = th + pad * 2
                    if (!dry) {
                        doc.roundedRect(x, y, w, h, 5).fill(P.soft)
                        doc.rect(x, y, 4, h).fill(P.accent)
                        doc.fillColor(P.accent).font(F.head).fontSize(14).text(text, x + pad + 6, y + pad, { width: w - pad * 2 - 8 })
                    }
                    return h + 12
                },
            }

            // ---------- BULLETS ----------
            const indent = D.bullet === 'number' ? 24 : 18
            const drawBullet = (n, x, y) => {
                const cy = y + bodySize * 0.55
                if (D.bullet === 'dot') doc.circle(x + 4, cy, 2.4).fill(P.accent)
                else if (D.bullet === 'square') doc.rect(x + 2, cy - 2.6, 5.2, 5.2).fill(P.accent)
                else if (D.bullet === 'dash') doc.rect(x + 1, cy - 0.9, 8, 1.8).fill(P.accent)
                else if (D.bullet === 'arrow') doc.polygon([x + 2, cy - 3.4], [x + 7.5, cy], [x + 2, cy + 3.4]).fill(P.accent)
                else doc.fillColor(P.accent).font(F.head).fontSize(bodySize).text(`${n}.`, x, y, { width: 22, lineBreak: false })
            }

            // ---------- one section: heading + bullets ----------
            // Returns { height, endY }. endY is the y (on the CURRENT page) where the section ended.
            // paged = may start a new page when a bullet does not fit (single-column mode)
            const drawSection = (section, idx, x, y, w, { dry = false, paged = false } = {}) => {
                let cy = y + headings[D.heading](idx, section.heading, x, y, w, dry)
                section.points.forEach((point, n) => {
                    const h = textH(point, w - indent, F.body, bodySize, { lineGap })
                    if (paged && !dry && cy + h > BOTTOM) { doc.addPage(); cy = TOP }   // a bullet never splits across pages
                    if (!dry) {
                        drawBullet(n + 1, x, cy)
                        doc.fillColor(P.body).font(F.body).fontSize(bodySize)
                            .text(point, x + indent, cy, { width: w - indent, lineGap, align: D.align })
                    }
                    cy += h + 6
                })
                return { height: cy - y, endY: cy }
            }

            // ---------- build the document ----------
            let cursor = covers[D.cover]()

            // keep a heading together with its first bullet
            const ensureRoom = (section, idx, w) => {
                const head = headings[D.heading](idx, section.heading, 0, 0, w, true)
                const first = section.points[0] ? textH(section.points[0], w - indent, F.body, bodySize, { lineGap }) : 0
                if (cursor + head + first > BOTTOM) { doc.addPage(); cursor = TOP }
            }
            const drawSingle = (section, idx) => {
                ensureRoom(section, idx, contentW)
                const { endY } = drawSection(section, idx, L, cursor, contentW, { paged: true })
                cursor = endY + 14                                  // gap before the next section
            }

            // two-column "cards": a row = 2 sections side by side, as tall as the taller one
            const gutter = 22
            const colW = (contentW - gutter) / 2
            const pad = 13
            const inner = colW - pad * 2
            const rowHeight = (i) =>
                Math.max(...sections.slice(i, i + 2).map((s, k) => drawSection(s, i + k, 0, 0, inner, { dry: true }).height + pad * 2 - 4))

            // a tall cover can leave no room for the first row of cards -> an almost empty first page.
            // In that case use the normal single-column flow for the whole document.
            if (D.columns === 2 && cursor + rowHeight(0) > BOTTOM && BOTTOM - cursor > 200) D.columns = 1

            if (D.columns === 2) {
                for (let i = 0; i < sections.length; i += 2) {
                    const pair = sections.slice(i, i + 2)
                    const rowH = rowHeight(i)
                    if (rowH > BOTTOM - TOP) {                     // too tall for a card: fall back to full width
                        pair.forEach((s, k) => drawSingle(s, i + k))
                        continue
                    }
                    if (cursor + rowH > BOTTOM) { doc.addPage(); cursor = TOP }
                    pair.forEach((s, k) => {
                        const x = L + k * (colW + gutter)
                        doc.roundedRect(x, cursor, colW, rowH, 8).fill(P.soft)
                        drawSection(s, i + k, x + pad, cursor + pad, inner)
                    })
                    cursor += rowH + 16
                }
            } else {
                sections.forEach((s, i) => drawSingle(s, i))
            }

            // ---------- footer on every page ----------
            const range = doc.bufferedPageRange()
            for (let i = 0; i < range.count; i++) {
                doc.switchToPage(range.start + i)
                doc.page.margins.bottom = 0                        // otherwise drawing near the edge adds a page
                const fy = H - 42
                const label = `Page ${i + 1} of ${range.count}`
                doc.fillColor(P.muted).font('Helvetica').fontSize(8.5)
                if (D.footer === 'split') {
                    doc.rect(L, fy, contentW, 0.6).fill(P.line)
                    doc.fillColor(P.muted).text('Generated by SlothAi', L, fy + 10, { width: contentW / 2, lineBreak: false })
                        .text(label, L, fy + 10, { width: contentW, align: 'right', lineBreak: false })
                } else if (D.footer === 'center') {
                    doc.text(`-  ${i + 1}  -`, L, fy + 8, { width: contentW, align: 'center', lineBreak: false })
                } else if (D.footer === 'minimal') {
                    doc.text(`${i + 1} / ${range.count}`, L, fy + 8, { width: contentW, align: 'right', lineBreak: false })
                } else {                                           // strip
                    doc.rect(0, H - 8, W, 8).fill(P.accent)
                    doc.fillColor(P.muted).text(`SlothAi  |  ${label}`, L, fy + 6, { width: contentW, align: 'center', lineBreak: false })
                }
            }

            doc.end()   // finishes the PDF -> 'end' event -> Promise resolves
        } catch (error) {
            reject(error)
        }
    })
}
