import {test} from 'node:test'
import assert from 'node:assert/strict'
import jsQR from 'jsqr'
import {phoneAddress} from '../src/client/pairing-policy.js'
import {phoneQr} from '../src/client/phone-qr.js'

const tailscale={enabled:true,transport:'tailscale',phase:'started',hostname:'mac.example.ts.net'}
const custom={enabled:true,transport:'custom-https',phase:'custom',hostname:'private.example.org'}

test('phone addresses require an active transport and a bare, validated hostname',()=>{
  for (const value of [null,{}, {...custom,enabled:false}, {...custom,phase:'off'},
    {...tailscale,phase:'starting'}, {...tailscale,phase:'retrying'},
    {...tailscale,phase:'custom'}, {...custom,phase:'started'}, {...custom,transport:'unknown'},
    {...tailscale,hostname:custom.hostname}]) {
    assert.equal(phoneAddress(value),null)
  }
  for (const hostname of [null,'','localhost','127.0.0.1','https://example.org',
    'name@example.org','example.org:443','example.org/','example.org?query','example.org#fragment']) {
    assert.equal(phoneAddress({...custom,hostname}),null)
  }
})

// Rasterize the actual single-row SVG runs. Read the pixels with a decoder
// independent of the encoder, including all four sides of the quiet zone.
function scan({size,path}) {
  const scale=Math.round(208/size)
  const width=size*scale
  const pixels=new Uint8ClampedArray(width*width*4).fill(255)
  let consumed=0
  for (const [run,left,top,count] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
    consumed+=run.length
    const x=Number(left),y=Number(top),n=Number(count)
    assert.ok(x>=4 && y>=4 && x+n<=size-4 && y<size-4)
    for (let row=y*scale;row<(y+1)*scale;row++) {
      for (let col=x*scale;col<(x+n)*scale;col++) {
        const i=(row*width+col)*4
        pixels.fill(0,i,i+3)
      }
    }
  }
  assert.equal(consumed,path.length)
  return jsQR(pixels,width,width)?.data
}

test('scanned QR opens exactly the private HTTPS origin, even at the DNS length limit',()=>{
  const longest=['a'.repeat(63),'b'.repeat(63),'c'.repeat(63),'d'.repeat(49),'example.org'].join('.')
  assert.equal(longest.length,253)
  for (const access of [tailscale,custom,{...custom,hostname:longest}]) {
    const address=phoneAddress({...access,revision:'ignored',code:'ignored'})
    assert.equal(address,'https://'+access.hostname)
    assert.equal(scan(phoneQr(address)),address)
  }
})
