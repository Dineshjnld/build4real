const agent = document.querySelector('#my-agent')
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
let journey

function followNavigation() {
  journey?.cancel()
  if (!agent || reduceMotion.matches || document.hidden) return
  const route = location.hash.split('/')[0] || '#home'
  const destination = [...document.querySelectorAll('#primary-links a, #my-agent, #my-profile')]
    .find(link => link.hash === route && link.getBoundingClientRect().width)
  const start = agent.getBoundingClientRect()
  const end = destination?.getBoundingClientRect() ?? start
  if (!start.width || !end.width) return
  const walker = agent.querySelector('svg').cloneNode(true)
  walker.setAttribute('aria-hidden','true')
  Object.assign(walker.style,{position:'fixed',left:start.left+'px',top:start.bottom-14+'px',
    width:'22px',height:'22px',color:'var(--accent, #167650)',pointerEvents:'none',zIndex:'99'})
  document.body.append(walker)
  const distance = end.left-start.left+(end.width-22)/2
  const steps = Array.from({length:11},(_,i)=>({
    transform:'translate('+distance*i/10+'px,'+((end.bottom-start.bottom)*i/10-(i%2)*4)+'px) rotate('+(i%2?5:-4)+'deg)',
    opacity:i===10?0:1
  }))
  journey = walker.animate(steps,{duration:680,easing:'ease-in-out'})
  journey.finished.then(()=>walker.remove(),()=>walker.remove())
}
window.addEventListener('hashchange', followNavigation)
reduceMotion.addEventListener('change',()=>journey?.cancel())
