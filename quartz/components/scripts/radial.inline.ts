import { claim, layout, Edge, Kind, Link, Node, PageInfo, Show } from "../../util/radial"
import { FullSlug, getFullSlug, pathToRoot } from "../../util/path"

type Data = { pages: Record<string, PageInfo>; links: Link[] }
const SVG = "http://www.w3.org/2000/svg"
let cache: Promise<Data> | undefined

function el(tag: string, attrs: Record<string, string> = {}, text?: string) {
  const node = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  if (text !== undefined) node.textContent = text
  return node
}

// two short lines at most, so names fit around a small circle
function wrap(title: string, width: number): string[] {
  const lines: string[] = [""]
  for (const word of title.split(" ")) {
    const last = lines[lines.length - 1]
    if (last && (last + " " + word).length > width) lines.push(word)
    else lines[lines.length - 1] = last ? last + " " + word : word
  }
  const short = lines.slice(0, 2).map((l) => (l.length > width ? l.slice(0, width - 1) + "…" : l))
  if (lines.length > 2) short[1] = short[1].replace(/…$/, "").slice(0, width - 1) + "…"
  return short
}

async function setup() {
  const box = document.querySelector<HTMLElement>(".radial[data-centre]")
  if (!box) return
  const here = getFullSlug(window)
  const root = pathToRoot(here)
  cache ??= fetch(`${root}/connections.json`).then((r) => {
    if (!r.ok) throw new Error("no connections.json")
    return r.json() as Promise<Data>
  })
  let data: Data
  try {
    data = await cache
  } catch {
    cache = undefined
    return
  }
  const start = box.dataset.centre!
  if (!data.pages[start]) return
  box.hidden = false

  const canvas = box.querySelector<HTMLElement>(".radial-canvas")!
  const list = box.querySelector<HTMLElement>(".radial-list")!
  const why = box.querySelector<HTMLElement>(".radial-why")!
  const trailBox = box.querySelector<HTMLElement>(".radial-trail")!
  const show: Show = { link: true, bridge: true, theme: true }
  // page changes can keep the same checkboxes, so start from what they show
  for (const input of box.querySelectorAll<HTMLInputElement>("input[data-kind]")) {
    show[input.dataset.kind as Kind] = input.checked
  }
  const trail: string[] = [start]

  const href = (slug: string) => `${root}/${slug as FullSlug}`
  const title = (slug: string) => data.pages[slug].title
  const sentence = (e: Edge) => claim(e, title)
  // the list already names the other page, so only directed links need the whole sentence
  const describe = (e: Edge) =>
    e.kind === "theme" ? e.reason : e.type === "related" ? "listed as related" : sentence(e)

  function go(slug: string) {
    const at = trail.indexOf(slug)
    if (at >= 0) trail.length = at + 1
    else trail.push(slug)
    draw()
    canvas.querySelector<SVGElement>(".radial-node.centre")?.focus({ preventScroll: true })
  }

  function item(edge: Edge) {
    const li = document.createElement("li")
    const a = document.createElement("a")
    a.href = href(edge.target)
    a.className = "internal"
    a.textContent = title(edge.target)
    li.append(a, ` — ${describe(edge)}`)
    return li
  }

  function draw() {
    const centre = trail[trail.length - 1]
    const { nodes, edges, overflow } = layout(centre, data.links, data.pages, show)

    trailBox.replaceChildren(
      ...trail.slice(0, -1).flatMap((slug) => {
        const back = document.createElement("button")
        back.type = "button"
        back.textContent = title(slug)
        back.addEventListener("click", () => go(slug))
        return [back, " › "]
      }),
    )
    if (centre !== start) {
      const open = document.createElement("a")
      open.href = href(centre)
      open.className = "internal radial-open"
      open.textContent = `Open “${title(centre)}”`
      trailBox.append(open)
    }

    why.textContent = ""
    canvas.replaceChildren()
    list.replaceChildren(...[...edges.filter((e) => e.source === centre), ...overflow].map(item))
    if (nodes.length === 1) {
      const none = document.createElement("p")
      const home = document.createElement("a")
      home.href = `${root}/`
      home.textContent = "See the whole garden"
      none.append("No connections yet. ", home, ".")
      canvas.append(none)
      return
    }

    const width = Math.max(canvas.clientWidth, 260)
    const small = width < 500
    const height = Math.round(Math.min(Math.max(width * 1.15, 380), 520))
    const chars = small ? 13 : 18
    const half = chars * 3.1
    const first = nodes.filter((n) => n.ring === 1)
    const at = (n: Node) => {
      // a full inner ring alternates near and far, so neighbouring names do not collide
      const step = first.length > 6 ? (first.indexOf(n) % 2 ? 0.14 : -0.1) : 0
      const reach = n.ring === 0 ? 0 : n.ring === 1 ? 0.62 + step : 0.98
      return {
        x: width / 2 + Math.cos(n.angle) * reach * (width / 2 - 10),
        y: height / 2 + Math.sin(n.angle) * reach * (height / 2 - 24),
      }
    }
    const place = new Map(nodes.map((n) => [n.slug, at(n)]))
    // crop to what is drawn, leaving room for names above and below
    const ys = [...place.values()].map((p) => p.y)
    const top = Math.min(...ys) - 40
    const svg = el("svg", {
      viewBox: `0 ${top} ${width} ${Math.max(...ys) + 40 - top}`,
      width: "100%",
      role: "group",
    })
    svg.setAttribute("aria-label", `Connections of ${title(centre)}`)

    for (const e of edges) {
      const a = place.get(e.source)!
      const b = place.get(e.target)!
      svg.append(
        el("line", {
          class: `radial-edge ${e.kind}`,
          x1: `${a.x}`,
          y1: `${a.y}`,
          x2: `${b.x}`,
          y2: `${b.y}`,
        }),
      )
    }

    for (const n of nodes) {
      const { x, y } = place.get(n.slug)!
      const edge = edges.find((e) => e.target === n.slug)
      const g = el("g", {
        class: `radial-node ${n.ring === 0 ? "centre" : edge!.kind} ring${n.ring}`,
        tabindex: "0",
        role: "button",
        "aria-label": edge ? `${title(n.slug)}: ${sentence(edge)}` : title(n.slug),
      })
      g.append(
        el("circle", {
          cx: `${x}`,
          cy: `${y}`,
          r: n.ring === 0 ? "9" : n.ring === 1 ? "7" : "4",
        }),
      )
      // the outer ring is crowded on a narrow box, so its names show on focus or hover
      const lines = wrap(title(n.slug), chars)
      const tx = Math.min(Math.max(x, half), width - half)
      const above = y < height / 2 && n.ring !== 0
      const ty = above ? y - 11 - (lines.length - 1) * 12 : y + 20
      const text = el("text", {
        x: `${tx}`,
        y: `${ty}`,
        "text-anchor": "middle",
      })
      if (n.ring === 2 && small) text.classList.add("quiet")
      lines.forEach((line, i) => text.append(el("tspan", { x: `${tx}`, dy: i ? "12" : "0" }, line)))
      g.append(text)

      const tell = () => (why.textContent = edge ? sentence(edge) : "")
      const act = () =>
        n.ring === 0 ? window.spaNavigate(new URL(href(n.slug), location.toString())) : go(n.slug)
      g.addEventListener("pointerenter", tell)
      g.addEventListener("focus", tell)
      g.addEventListener("click", act)
      g.addEventListener("keydown", (ev) => {
        const key = (ev as KeyboardEvent).key
        if (key === "Enter" || key === " ") {
          ev.preventDefault()
          act()
        }
      })
      svg.append(g)
    }
    canvas.append(svg)
  }

  for (const input of box.querySelectorAll<HTMLInputElement>("input[data-kind]")) {
    const change = () => {
      show[input.dataset.kind as Kind] = input.checked
      draw()
    }
    input.addEventListener("change", change)
    window.addCleanup(() => input.removeEventListener("change", change))
  }
  let width = window.innerWidth
  const resize = () => {
    if (window.innerWidth !== width) {
      width = window.innerWidth
      draw()
    }
  }
  window.addEventListener("resize", resize)
  window.addCleanup(() => window.removeEventListener("resize", resize))
  draw()
}

document.addEventListener("nav", setup)
