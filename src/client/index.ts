import {config} from '../config.js'
import {createPanel as pairing} from './pairing.js'
import {createPanel as notifications} from './notifications.js'

type Loader = {load(module: {id: string; factory: (resolve: (id: string) => unknown) => unknown}): void}
const loader = (window as Window & {__ModuleLoader__?: Loader}).__ModuleLoader__
if (!loader) throw new Error('DSH client module loader required')
loader.load({
  id: 'dsh-remote-companion',
  factory(resolve) {
    const panel = 'dshDesktop' in globalThis ? pairing : notifications
    return panel(resolve, config.hostname)
  }
})
