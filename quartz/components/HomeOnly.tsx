import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

export default ((component?: QuartzComponent) => {
  const Inner = component!
  const HomeOnly: QuartzComponent = (props: QuartzComponentProps) =>
    props.fileData.slug === "index" ? <Inner {...props} /> : null

  HomeOnly.css = Inner.css
  HomeOnly.beforeDOMLoaded = Inner.beforeDOMLoaded
  HomeOnly.afterDOMLoaded = Inner.afterDOMLoaded
  return HomeOnly
}) satisfies QuartzComponentConstructor
