import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
// @ts-ignore
import script from "./scripts/radial.inline"
import style from "./styles/radial.scss"
import { classNames } from "../util/lang"

export default (() => {
  const RadialMap: QuartzComponent = ({ displayClass, fileData }: QuartzComponentProps) => {
    const slug = fileData.slug!
    if (slug === "index" || slug === "All-Pages" || slug === "404" || slug.startsWith("tags/"))
      return null
    return (
      <div class={classNames(displayClass, "radial")} data-centre={slug} hidden>
        <h3>Connections</h3>
        <p class="radial-trail"></p>
        <div class="radial-switches">
          <label>
            <input type="checkbox" data-kind="link" checked /> Links
          </label>
          <label>
            <input type="checkbox" data-kind="bridge" checked /> Bridges
          </label>
          <label>
            <input type="checkbox" data-kind="theme" checked /> Themes
          </label>
        </div>
        <div class="radial-canvas"></div>
        <p class="radial-why" aria-live="polite"></p>
        <ul class="radial-list"></ul>
      </div>
    )
  }

  RadialMap.css = style
  RadialMap.afterDOMLoaded = script
  return RadialMap
}) satisfies QuartzComponentConstructor
