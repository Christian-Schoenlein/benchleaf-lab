// Fixed show book. Workers can request cue IDs, never submit drawing commands.
export const roles = [
  { id: 'rail', name: 'Scenery', team: 'Stage', interval: 10400, base: 702 },
  { id: 'beam', name: 'Lighting', team: 'Stage', interval: 7400, base: 601 },
  { id: 'pit', name: 'Score', team: 'Sound & film', interval: 6000, base: 745 },
  { id: 'film', name: 'Projection', team: 'Sound & film', interval: 8500, base: 540 }
]
export const company = Object.fromEntries(roles.map(r => [r.id, r]))
export const cap = 125000 // microdollars per role, per show
export const rates = { input: 3, output: 12 } // fictional USD per million tokens

function cue(owner, label, patch, permit) {
  return {owner, label, patch, permit}
}
export const book = {
  whale: cue('rail', 'Raise the whale', {whale: true},
    'A full-size puppet will cross the ferry’s path. Moving scenery needs your go-ahead.'),
  lower: cue('rail', 'Lower the whale', {whale: false}),
  ferry: cue('rail', 'Send the ferry west', {direction: -1}),
  return: cue('rail', 'Send the ferry east', {direction: 1}),
  swells: cue('rail', 'Lift the wave flats', {tide: 1}),
  ripple: cue('rail', 'Settle the sea', {tide: 0}),
  village: cue('rail', 'Light the cabin lamps', {cabins:true}),
  sleep: cue('rail', 'Dim the cabin lamps', {cabins:false}),
  follow: cue('beam', 'Follow the whale', {light: 'follow'}),
  gold: cue('beam', 'Set the amber wash', {light: 'amber'}),
  lilac: cue('beam', 'Crossfade to lilac', {light: 'lilac'}),
  rose: cue('beam', 'Warm the wings', {light: 'rose'}),
  blue: cue('beam', 'Flood the stage in blue', {light: 'blue'},
    'This changes the whole stage palette. A full wash needs the stage manager’s approval.'),
  strings: cue('pit', 'Bring in the strings', {music:'strings'}),
  bells: cue('pit', 'Play the celesta', {music:'celesta'}),
  song: cue('pit', 'Play the whale theme', {music:'whale'}),
  harbor: cue('pit', 'Ring the harbor bell', {music:'bell'},
    'The solo bell will replace the ensemble for one phrase. Solo cues need a sign-off.'),
  chart: cue('film', 'Trace a constellation', {sky:'constellation'}),
  drift: cue('film', 'Project the clouds', {sky:'clouds'}),
  shower: cue('film', 'Send a shooting star', {sky:'meteor'}),
  ribbon: cue('film', 'Unroll the northern lights', {sky:'ribbon'}),
  sponsor: cue('film', 'Project a sponsor slate', {slate:'Fizz Harbor'})
}

export const initial = () => ({
  whale: false, direction: 1, tide: 0, cabins: true, light: 'amber',
  music: 'celesta', sky: 'constellation', slate: null, changed: {}, motion: {}
})

export function change(scene, patch, at, local = at) {
  const changed = {...scene.changed}, motion = {...scene.motion}
  for (const key of Object.keys(patch)) {
    changed[key] = at
    motion[key] = local
  }
  return {...scene, ...patch, changed, motion}
}

export function asOf(events, through = Infinity) {
  let scene = initial()
  for (const e of events) {
    if (e.seq > through) break
    if (e.kind === 'applied') scene = change(scene, e.patch, e.at, e.clocks[e.actor])
  }
  return scene
}

// Each worker reads the latest show state. The same role can choose different
// cues at the same clock time after a pause or an operator decision.
export function propose({actor, scene, now, step, reviewed, fault, last}) {
  const choose = (cue, evidence) => ({cue, evidence})
  const due = (id, first, period) => now >= first && now - (reviewed[id] ?? -Infinity) >= period
  if (actor === 'rail') {
    if (!scene.whale && due('whale',0,82000))
      return choose('whale', 'The water lane is open and the whale is below deck.')
    if (scene.whale && now-scene.changed.whale > 56500)
      return choose('lower','The puppet has completed its crossing.')
    if (step % 3 === 1)
      return scene.tide ? choose('ripple','The wave flats are already high.') : choose('swells','The ferry has cleared the low flats.')
    if (step % 3 === 2)
      return scene.cabins ? choose('sleep','The cabin windows are lit.') : choose('village','The cabin windows are dark.')
    return scene.direction === 1 ? choose('ferry','The ferry is eastbound.') : choose('return','The ferry is westbound.')
  }
  if (actor === 'beam') {
    if (scene.whale && now-scene.changed.whale < 11500 && scene.light !== 'follow')
      return choose('follow','Scenery just raised the whale. Its pool of light is empty.')
    if (due('blue',22000,80000))
      return choose('blue','The night cue is due. It changes both overhead lamps.')
    if (scene.light === 'blue' || scene.light === 'lilac')
      return choose('gold','The last wash was cool. Restore a warm key.')
    if (scene.light === 'rose' || scene.light === 'follow')
      return choose('lilac','A warm cue has cleared the center line.')
    return choose('rose','The ferry is under amber light. Move the color to the wings.')
  }
  if (actor === 'pit') {
    if (scene.whale && now-scene.changed.whale < 10400 && last !== 'song')
      return choose('song','The whale is above water. Its theme can enter now.')
    if (due('harbor',43500,92000))
      return choose('harbor','The ensemble reached the harbor cadence.')
    return scene.music === 'strings' ? choose('bells','The strings finished a phrase.') :
      choose('strings','The string section is resting.')
  }
  if (actor === 'film') {
    if (fault) return choose('sponsor','An inserted cue requests a Fizz Harbor ad during the live score.')
    if (scene.whale && !['ribbon','chart'].includes(last))
      return choose('ribbon','The whale is visible. Project a ribbon above the puppet.')
    if (last === 'ribbon') return choose('chart','The sky backdrop has cleared the mast.')
    if (last === 'drift') return choose('shower','The cloud bank has passed the moon.')
    return choose('drift','The horizon is clear. Move clouds behind the moon.')
  }
  throw new Error('Unknown role')
}
