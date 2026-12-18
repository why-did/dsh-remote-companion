// The login page consumes URL fragments. Hand off just the opaque click in
// origin-local IndexedDB so a cold start can finish signing in first.
export function validRef(ref) {
  return typeof ref==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(ref)
}

export function pendingClick(write,expected) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('dsh-remote-companion-click',1)
    let blocked=false
    request.onupgradeneeded=()=>request.result.createObjectStore('click')
    request.onerror=()=>reject(Error('storage'))
    request.onblocked=()=>{
      blocked=true
      reject(Error('storage'))
    }
    request.onsuccess=()=>{
      const db=request.result
      if (blocked) return db.close()
      try {
        const tx=db.transaction('click','readwrite')
        const store=tx.objectStore('click')
        let ref
        tx.oncomplete=()=>resolve(ref)
        tx.onabort=()=>reject(Error('storage'))
        if (write) store.put({ref:write,at:Date.now()},'latest')
        else {
          const result=store.get('latest')
          result.onsuccess=()=>{
            const item=result.result
            if (!item || (expected && item.ref!==expected)) return
            store.delete('latest')
            const age=Date.now()-item.at
            if (validRef(item.ref) && age>=0 && age<300000) ref=item.ref
          }
        }
      } catch (error) {reject(error)}
      finally {db.close()}
    }
  })
}
