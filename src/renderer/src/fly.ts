/** Animates a small dot from `from` to the Queue entry in the sidebar, then pulses the target. */
export function flyToQueue(from: HTMLElement): void {
  const target = document.querySelector<HTMLElement>('[data-nav="queue"]')
  if (!target) return
  const a = from.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  const dot = document.createElement('div')
  dot.className =
    'pointer-events-none fixed z-[100] h-3 w-3 rounded-full bg-accent shadow-[0_0_12px_#8b5cf6]'
  dot.style.left = `${a.left + a.width / 2 - 6}px`
  dot.style.top = `${a.top + a.height / 2 - 6}px`
  document.body.appendChild(dot)
  const dx = b.left + 24 - (a.left + a.width / 2)
  const dy = b.top + b.height / 2 - (a.top + a.height / 2)
  dot
    .animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        {
          transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 80}px) scale(1.4)`,
          opacity: 1,
          offset: 0.5
        },
        { transform: `translate(${dx}px, ${dy}px) scale(0.5)`, opacity: 0.6 }
      ],
      { duration: 650, easing: 'cubic-bezier(.5,0,.5,1)' }
    )
    .finished.then(() => {
      dot.remove()
      target.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }],
        { duration: 250 }
      )
    })
}
