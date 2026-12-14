// One pixel in Mojangles is 100 / 1000 em. Use integral screen pixels
// for each step, including when moving a window between monitors.
function updateType() {
  const ratio = window.devicePixelRatio || 1
  const size = (target: number) => (Math.max(1, Math.round((target * ratio) / 10)) * 10) / ratio
  const root = document.documentElement.style
  for (const [name, target] of Object.entries({
    compact: 15,
    body: 17,
    title: 22,
    logo: 34,
    home: 50,
    preview: 20,
  })) {
    const px = size(target)
    root.setProperty('--mc-' + name, px + 'px')
  }
  root.setProperty('--mc-pixel', size(20) / 10 + 'px')
  const query = matchMedia('(resolution: ' + ratio + 'dppx)')
  query.addEventListener('change', updateType, { once: true })
}
updateType()
