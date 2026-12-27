// Who goes where on the radial map. No DOM here, so it can be tested on its own.
export type Link = { source: string; target: string; type: string; reason: string; bridge: boolean }
export type PageInfo = { title: string; domain: string; tags: string[] }
export type Kind = "bridge" | "link" | "theme"
export type Node = { slug: string; ring: 0 | 1 | 2; angle: number }
export type Edge = { source: string; target: string; kind: Kind; type: string; reason: string }
export type Show = Record<Kind, boolean>

const RING1 = 12
const RING2 = 24
const THEMES = 5
const COMMON = new Set(["concept", "mental-model"])
const rank = (e: Edge) => (e.kind === "bridge" ? 0 : e.kind === "theme" ? 3 : e.type === "related" ? 2 : 1)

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
      .map((e) => (e.source === from ? e : { ...e, source: from, target: e.source }))
  const sorted = (edges: Edge[]) =>
    edges.sort((a, b) => rank(a) - rank(b) || a.target.localeCompare(b.target))

  const first = sorted(around(centre))
  const here = pages[centre]
  if (here && show.theme) {
    const linked = new Set([centre, ...first.map((e) => e.target)])
    const themes: Edge[] = []
    for (const slug of Object.keys(pages).sort()) {
      if (linked.has(slug) || themes.length === THEMES) continue
      const tag = pages[slug].tags.find((t) => !COMMON.has(t) && here.tags.includes(t))
      const shared = tag ?? (here.domain && pages[slug].domain === here.domain ? here.domain : "")
      if (shared) {
        themes.push({ source: centre, target: slug, kind: "theme", type: "theme", reason: `both on ${shared}` })
      }
    }
    first.push(...themes)
  }

  const inner = first.slice(0, RING1)
  const seen = new Set([centre, ...first.map((e) => e.target)])
  const outer: Edge[] = []
  for (const parent of inner) {
    for (const edge of sorted(around(parent.target))) {
      if (outer.length < RING2 && !seen.has(edge.target)) {
        seen.add(edge.target)
        outer.push(edge)
      }
    }
  }

  const spread = (edges: Edge[], ring: 1 | 2): Node[] =>
    edges.map((e, i) => ({
      slug: e.target,
      ring,
      // start at the top; the outer ring is turned half a step so names do not stack
      angle: (2 * Math.PI * (i + (ring === 2 ? 0.5 : 0))) / edges.length - Math.PI / 2,
    }))
  return {
    nodes: [{ slug: centre, ring: 0, angle: 0 }, ...spread(inner, 1), ...spread(outer, 2)],
    edges: [...inner, ...outer],
    overflow: first.slice(RING1),
  }
}
