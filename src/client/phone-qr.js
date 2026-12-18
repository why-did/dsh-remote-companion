import {encode} from 'uqr'

// Keep the quiet zone and the high-contrast background in the SVG itself.
// Use one path so typing the approval code doesn't update hundreds of nodes.
export function phoneQr(address) {
  const {data,size} = encode(address,{border:4,ecc:'M',boostEcc:true})
  let path = ''
  for (const [y,row] of data.entries()) {
    for (let x=0; x<size;) {
      if (!row[x]) { x++; continue }
      const start = x
      while (row[x]) x++
      const run = x-start
      path += `M${start} ${y}h${run}v1h-${run}z`
    }
  }
  return {path,size}
}

export function createPhoneAddress({createElement:h,useMemo},control) {
  return function PhoneAddress({address,t}) {
    const qr = useMemo(()=>{
      try { return phoneQr(address) }
      catch { return null } // Leave the selectable HTTPS address usable.
    },[address])
    return h('div',{style:{display:'flex',flexWrap:'wrap',alignItems:'center',gap:18}},
      qr && h('svg',{
        role:'img','aria-label':t('qrLabel'),viewBox:`0 0 ${qr.size} ${qr.size}`,
        shapeRendering:'crispEdges',width:qr.size*Math.round(208/qr.size),
        style:{maxWidth:'100%',height:'auto',display:'block',forcedColorAdjust:'none'}
      },
      h('rect',{width:qr.size,height:qr.size,fill:'#fff'}),
      h('path',{d:qr.path,fill:'#000'})),
      h('div',{style:{display:'grid',gap:8,flex:'1 1 220px',minWidth:0}},
        qr && h('strong',null,t('scan')),
        h('div',null,t(qr?'manual':'phone')),
        h('code',{style:{...control,userSelect:'all',fontFamily:'monospace',overflowWrap:'anywhere'}},address)))
  }
}
