// DSH rc.4's Desktop provider creates a fixed owner Peer but doesn't bind it
// to Device Hub. Only consider the server-owned Peer passed after admission.
// Browser cookies, headers, loopback addresses and client flags are not proof
// of Desktop identity. Unknown provider layouts leave the panel read-only.
export function registerDesktopDevice(ctx) {
  ctx.inject(['webServer','deviceHub'], scope => {
    const hub=scope.deviceHub
    function observe(peer) {
      try {
        if (peer?.principal?.kind!=='owner' || !peer.id || peer.signal.aborted) return
        // createPeer() creates a child scope of the provider's Cordis context.
        const provider=peer.ctx?.fiber?.parent?.fiber?.runtime
        if (provider?.name!=='host-authentication-desktop' || hub.lookup(peer)) return
        scope.effect(()=>hub.bind(peer,{id:peer.id,kind:'desktop',secure:false}),
          'Remote Companion Desktop presence')
      } catch {
        // Never interfere with rendering or the underlying connection.
        console.warn('Remote Companion could not identify Desktop for device management')
      }
    }
    scope.on('webserver/index-inject',(_table,peer)=>observe(peer))
    scope.on('webserver/upgrade',(_request,_socket,_head,peer,next)=>{
      observe(peer)
      return next()
    })
  })
}
