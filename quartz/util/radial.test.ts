import test, { describe } from "node:test"
import assert from "node:assert"
import { claim, layout, Link, PageInfo } from "./radial"

const page = (over: Partial<PageInfo> = {}): PageInfo => ({
  title: "",
  domain: "",
  tags: [],
  ...over,
})
const pages = (...names: string[]) => Object.fromEntries(names.map((n) => [n, page()]))
const link = (source: string, target: string, type = "builds on", bridge = false): Link => ({
  source,
  target,
  type,
  reason: "why",
  bridge,
})
const ring = (r: ReturnType<typeof layout>, n: number) =>
  r.nodes.filter((x) => x.ring === n).map((x) => x.slug)

describe("layout", () => {
  test("an unconnected centre stands alone", () => {
    const r = layout("a", [], pages("a", "b"))
    assert.deepStrictEqual(
      r.nodes.map((n) => n.slug),
      ["a"],
    )
    assert.deepStrictEqual(r.edges, [])
  })

  test("a hub shows 12 and lists the rest", () => {
    const names = Array.from({ length: 30 }, (_, i) => "n" + String(i).padStart(2, "0"))
    const r = layout(
      "hub",
      names.map((n) => link("hub", n)),
      pages("hub", ...names),
    )
    assert.strictEqual(ring(r, 1).length, 12)
    assert.strictEqual(r.overflow.length, 18)
  })

  test("order is bridges, accepted links, note lists, then themes", () => {
    const p = pages("a", "b", "c", "d", "e")
    p.a.tags = p.b.tags = ["x"]
    const links = [link("c", "a", "related"), link("a", "d"), link("a", "e", "applies to", true)]
    const r = layout("a", links, p)
    assert.deepStrictEqual(ring(r, 1), ["e", "d", "c", "b"])
    assert.deepStrictEqual(
      r.edges.map((e) => e.kind),
      ["bridge", "link", "link", "theme"],
    )
  })

  test("a first-ring page never repeats in the second ring", () => {
    const r = layout(
      "a",
      [link("a", "b"), link("a", "c"), link("b", "c"), link("b", "d"), link("c", "d")],
      pages("a", "b", "c", "d"),
    )
    assert.deepStrictEqual(ring(r, 1), ["b", "c"])
    assert.deepStrictEqual(ring(r, 2), ["d"])
  })

  test("outer pages sit beside their parent, and parents share the ring", () => {
    const kids = ["c1", "c2", "c3", "c4", "c5", "c6"]
    const links = [
      link("a", "p"),
      link("a", "q"),
      link("a", "r"),
      ...kids.map((k) => link("p", k)),
      link("q", "z"),
    ]
    const r = layout("a", links, pages("a", "p", "q", "r", "z", ...kids))
    const angle = (slug: string) => r.nodes.find((n) => n.slug === slug)!.angle
    assert.strictEqual(r.edges.filter((e) => e.source === "p").length, 3)
    for (const e of r.edges.filter((e) => e.source !== "a")) {
      assert.ok(Math.abs(angle(e.target) - angle(e.source)) <= Math.PI / 3, e.target)
    }
  })

  test("a directed link reads the same way from either end", () => {
    const links = [link("a", "b", "applies to")]
    const title = (s: string) => s.toUpperCase()
    for (const centre of ["a", "b"]) {
      const edge = layout(centre, links, pages("a", "b")).edges[0]
      assert.strictEqual(claim(edge, title), "A applies to B: why")
    }
  })

  test("themes come from shared tags or domain, never common tags, at most five", () => {
    const p = pages("a", "b", "c")
    p.a.tags = p.b.tags = ["concept", "mental-model"]
    assert.deepStrictEqual(ring(layout("a", [], p), 1), [])
    const many = pages("a", ..."bcdefgh".split(""))
    Object.values(many).forEach((v) => (v.domain = "reasoning"))
    Object.assign(many, pages(..."ijklmnopqrst".split("")))
    assert.strictEqual(ring(layout("a", [], many), 1).length, 5)
  })

  test("a subject or tag on most pages is no theme", () => {
    const names = "abcdefgh".split("")
    const p = pages(...names)
    names.forEach((n) => (p[n] = page({ domain: "reasoning", tags: ["everywhere"] })))
    p.a.tags = p.b.tags = ["everywhere", "rare"]
    const r = layout("a", [], p)
    assert.deepStrictEqual(ring(r, 1), ["b"])
    assert.strictEqual(r.edges[0].reason, "both on rare")
  })

  test("switching a kind off removes its lines", () => {
    const p = pages("a", "b", "c")
    p.a.domain = p.c.domain = "d"
    const r = layout("a", [link("a", "b")], p, {
      link: false,
      bridge: true,
      theme: true,
    })
    assert.deepStrictEqual(ring(r, 1), ["c"])
  })

  test("a link to a page that is not listed is ignored", () => {
    assert.strictEqual(layout("a", [link("a", "gone")], pages("a")).nodes.length, 1)
  })
})
