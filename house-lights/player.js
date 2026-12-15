import { propose } from './company.js'

self.onmessage = ({data}) => {
  const {job, actor, generation} = data
  self.postMessage({job, actor, generation, ...propose(data)})
}
