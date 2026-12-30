// Each group owns one drawing. Movement changes its transform, not its DOM
// descendants. In particular, a pointer press can span several game ticks.
export type Layer = { key: string; art: string; transform?: string }

type Entry = Layer & { node: SVGGElement }
const layers = new WeakMap<Element, Map<string, Entry>>()

export function paint(root: Element, parts: Layer[]) {
  let current = layers.get(root)
  if (!current) layers.set(root, (current = new Map()))
  const keys = new Set(parts.map((p) => p.key))
  for (const [key, entry] of current) {
    if (!keys.has(key)) {
      entry.node.remove()
      current.delete(key)
    }
  }
  let next = root.firstElementChild
  for (const part of parts) {
    let item = current.get(part.key)
    if (!item) {
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      node.setAttribute('data-layer', part.key)
      node.setAttribute('pointer-events', 'none')
      current.set(part.key, (item = { key: part.key, art: '', node }))
    }
    if (item.art !== part.art) {
      item.node.innerHTML = part.art
      item.art = part.art
    }
    if (item.transform !== part.transform) {
      if (part.transform) item.node.setAttribute('transform', part.transform)
      else item.node.removeAttribute('transform')
      item.transform = part.transform
    }
    if (item.node !== next) root.insertBefore(item.node, next)
    next = item.node.nextElementSibling
  }
}

// Non-interactive previews use the same drawings and need no browser DOM.
export function markup(parts: Layer[]) {
  return parts
    .map((p) => (p.transform ? '<g transform="' + p.transform + '">' + p.art + '</g>' : p.art))
    .join('')
}
