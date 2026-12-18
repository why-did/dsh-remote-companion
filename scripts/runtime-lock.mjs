import {isDeepStrictEqual} from 'node:util'

// npm pack omits package-lock.json. Preserve the locked runtime tree in its
// packable equivalent, without carrying the compiler and build tools along.
export function runtimeLock(lock, pkg) {
  const root=lock.packages?.['']
  if (lock.lockfileVersion!==3 || root?.name!==pkg.name || root.version!==pkg.version ||
      !isDeepStrictEqual(root.dependencies,pkg.dependencies)) {
    throw Error('Expected a matching npm v3 package lock')
  }
  const packages=Object.fromEntries(Object.entries(lock.packages).filter(([,p])=>!p.dev))
  const {name,version,dependencies,engines}=pkg
  packages['']={name,version,license:pkg.license,dependencies,engines}
  return {name,version,lockfileVersion:3,requires:true,packages}
}
