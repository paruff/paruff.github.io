// Who goes where on the radial map. No DOM here, so it can be tested on its own.
export type Link = {
  source: string
  target: string
  type: string
  reason: string
  bridge: boolean
}
export type PageInfo = { title: string; domain: string; tags: string[] }
export type Kind = "bridge" | "link" | "theme"
export type Node = { slug: string; ring: 0 | 1 | 2; angle: number }
// `source` is always the end nearer the centre; `reversed` says the owner wrote it the other way
export type Edge = {
  source: string
  target: string
  kind: Kind
  type: string
  reason: string
  reversed?: boolean
}
export type Show = Record<Kind, boolean>

const RING1 = 12
const RING2 = 24
const THEMES = 5
const COMMON = new Set(["concept", "mental-model"])
const rank = (e: Edge) =>
  e.kind === "bridge" ? 0 : e.kind === "theme" ? 3 : e.type === "related" ? 2 : 1

export function layout(
  centre: string,
  links: Link[],
  pages: Record<string, PageInfo>,
  show: Show = { link: true, bridge: true, theme: true },
): { nodes: Node[]; edges: Edge[]; overflow: Edge[] } {
  const direct = links
    .filter((l) => pages[l.source] && pages[l.target])
    .map((l): Edge => ({ ...l, kind: l.bridge ? "bridge" : "link" }))
    .filter((e) => show[e.kind])
  // every edge here points away from `from`
  const around = (from: string) =>
    direct
      .filter((e) => e.source === from || e.target === from)
      .map((e) =>
        e.source === from ? e : { ...e, source: from, target: e.source, reversed: true },
      )
  const sorted = (edges: Edge[]) =>
    edges.sort((a, b) => rank(a) - rank(b) || a.target.localeCompare(b.target))

  // a subject or tag that most pages carry says nothing about any two of them
  const count = new Map<string, number>()
  for (const info of Object.values(pages)) {
    for (const name of new Set([info.domain, ...info.tags])) {
      count.set(name, (count.get(name) ?? 0) + 1)
    }
  }
  const most = Math.max(Object.keys(pages).length / 2, 5)
  const telling = (name: string) => !!name && !COMMON.has(name) && count.get(name)! <= most

  const first = sorted(around(centre))
  const here = pages[centre]
  if (here && show.theme) {
    const linked = new Set([centre, ...first.map((e) => e.target)])
    const themes: Edge[] = []
    for (const slug of Object.keys(pages).sort()) {
      if (linked.has(slug) || themes.length === THEMES) continue
      const tag = pages[slug].tags.find((t) => telling(t) && here.tags.includes(t))
      const domain = pages[slug].domain === here.domain && telling(here.domain) ? here.domain : ""
      const shared = tag ?? domain
      if (shared) {
        themes.push({
          source: centre,
          target: slug,
          kind: "theme",
          type: "theme",
          reason: `both on ${shared}`,
        })
      }
    }
    first.push(...themes)
  }

  const inner = first.slice(0, RING1)
  const seen = new Set([centre, ...first.map((e) => e.target)])
  // each parent gets a slice of the circle, and no more children than fit in it
  const room = Math.min(3, Math.floor(RING2 / (inner.length || 1)))
  const slice = (2 * Math.PI) / (inner.length || 1)
  const angle = (i: number) => slice * i - Math.PI / 2 // start at the top
  const outer: Edge[] = []
  const placed: Node[] = []
  inner.forEach((parent, i) => {
    const kids = sorted(around(parent.target))
      .filter((e) => !seen.has(e.target))
      .slice(0, room)
    kids.forEach((edge, j) => {
      seen.add(edge.target)
      outer.push(edge)
      const offset = ((j + 1) / (kids.length + 1) - 0.5) * Math.min(slice, (2 * Math.PI) / 3)
      placed.push({ slug: edge.target, ring: 2, angle: angle(i) + offset })
    })
  })

  return {
    nodes: [
      { slug: centre, ring: 0, angle: 0 },
      ...inner.map((e, i): Node => ({ slug: e.target, ring: 1, angle: angle(i) })),
      ...placed,
    ],
    edges: [...inner, ...outer],
    overflow: first.slice(RING1),
  }
}

/** The connection in words, in the direction the owner wrote it. */
export function claim(e: Edge, title: (slug: string) => string): string {
  const [a, b] = e.reversed ? [e.target, e.source] : [e.source, e.target]
  if (e.kind === "theme") return `${title(a)} and ${title(b)}, ${e.reason}`
  if (e.type === "related") return `${title(a)} and ${title(b)}, listed as related`
  return `${title(a)} ${e.type} ${title(b)}: ${e.reason}`
}
