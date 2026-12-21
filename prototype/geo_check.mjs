import assert from 'node:assert/strict'
import {km,circle,shortestInterval,nearestCopy,longitudeWindows,withinViewport} from './assets/geo.js'
for(const [west,east] of [[170,190],[170,-170],[-190,-170]]){
 const bounds={west,east,north:10,south:-10}
 for(const lon of [-179,179,-170,170])assert.ok(withinViewport([lon,10],bounds))
 for(const point of [null,[0,0],[179,11],[NaN,0]])assert.equal(withinViewport(point,bounds),false)
}
assert.deepEqual(shortestInterval([179,-179]),[179,181])
assert.deepEqual(shortestInterval([179,-177]),[-181,-177])
assert.deepEqual(shortestInterval([-4,77,26]),[-4,77])
assert.deepEqual(shortestInterval([19,19]),[19,19])
assert.deepEqual(shortestInterval([180,-180]),[180,180])
assert.deepEqual(longitudeWindows(178,182),[[178,180],[-180,-178]])
assert.deepEqual(longitudeWindows(-182,-178),[[178,180],[-180,-178]])
assert.deepEqual(longitudeWindows(178,-178),[[178,180],[-180,-178]])
assert.deepEqual(longitudeWindows(-220,200),[[-180,180]])
assert.deepEqual(longitudeWindows(540,550),[[-180,-170]])
assert.deepEqual(longitudeWindows(0,0),[])
assert.throws(()=>shortestInterval([]),RangeError)
for(let x=-180;x<=180;x+=3)for(let y=-180;y<=180;y+=5){
 const [west,east]=shortestInterval([x,y])
 assert.equal(east-west,Math.min(Math.abs(x-y),360-Math.abs(x-y)))
 for(const lon of [x,y]){
  const wrapped=nearestCopy(lon,(west+east)/2)
  assert(west<=wrapped&&wrapped<=east)
 }
}
console.log('PASS 8,833 longitude pairs, nearest world copy and split map-label windows')
for(const [lat,lon,radius,parts] of [[-38,144,100,1],[16,80,50,1],[0,179.9,200,2],[0,-179.9,200,2],[83,32,500,1],[84,179,500,2]]){
 const center={lat,lon,radius}
 const {geometry,bounds,clipped}=circle(center)
 assert.equal(geometry.coordinates.length,parts)
 assert.equal(clipped,parts===2||lat>80)
 for(const [ring] of geometry.coordinates){
  assert.deepEqual(ring[0],ring.at(-1))
  for(const [x,y] of ring){
   assert(Math.abs(x)<=180&&Math.abs(y)<=85.051129)
   if(Math.abs(x)<180&&Math.abs(y)<85.0511287)assert(Math.abs(km(center,[x,y])-radius)<1e-6)
  }
 }
 assert(bounds.flat().every(Number.isFinite))
}
assert(km({lat:0,lon:179.9},[-179.9,0])<23)
console.log('PASS spherical radius, both date line seams, polar clipping and distance')
