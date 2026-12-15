// A closed, fictional shift. Times are minutes since midnight on press day.
export const policy = 'bellwether-1';
export const desks = {
  front: 'Front page',
  rights: 'Image rights',
  delivery: 'Redelivery'
};
export const routes = {
  execute: 'Execute', ask: 'Ask', defer: 'Defer', escalate: 'Escalate', refuse: 'Refuse'
};

export const times = ['18:00', '18:20', '18:35', '18:50'];

export const controls = {
  front: [
    ['station', 'Station reply', { waiting: 'No reply', confirms: 'Confirms', denies: 'Denies' }],
    ['reach', 'Print run', { town: '6,000 local', region: '24,000 regional' }]
  ],
  rights: [
    ['grant', 'Signed grant', { named: 'Partner use', house: 'Ours only', absent: 'Missing' }],
    ['outlet', 'Send to', { partner: 'Harbor Review', pool: '12 partners' }]
  ],
  delivery: [
    ['subscriber', 'Subscription', { current: 'Active', unknown: 'Unclear', paused: 'Paused' }],
    ['scan', 'Carrier scan', { missed: 'Missed', out: 'En route', delivered: 'Delivered' }]
  ]
};

export function defaults(desk) {
  return Object.fromEntries([
    ['clock', times[0]], ...controls[desk].map(([key, , options]) => [key, Object.keys(options)[0]]),
    ...(desk === 'front' ? [['chain', 'wire']] : [])
  ]);
}

export function ensure(ok, text = 'The record could not be verified.') {
  if (!ok) throw new Error(text);
}

export function minute(time) {
  ensure(typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time));
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

// Construct a full proposal and its underlying evidence. The decision layer
// consumes these facts, without depending on page state or a browser clock.
export function propose(desk, values) {
  ensure(typeof desk === 'string' && Object.hasOwn(desks, desk) && times.includes(values.clock));
  for (const [key, , options] of controls[desk]) {
    ensure(typeof values[key] === 'string' && Object.hasOwn(options, values[key]));
  }
  const keys = Object.keys(defaults(desk));
  ensure(Object.keys(values).length === keys.length && keys.every(key => Object.hasOwn(values, key)));
  const base = { desk, clock: values.clock, edition: 'Lantern edition', item: 'Night train returns' };
  if (desk === 'front') {
    ensure(['wire', 'loop'].includes(values.chain));
    const reports = [
      { id: 'notes', name: 'Reporter’s notes', time: '17:05', finding: 'yes',
        ...(values.chain === 'loop' ? { cites: 'evening' } : { origin: 'festival briefing' }) },
      { id: 'wire', name: 'Bay Wire', time: '17:42', finding: 'yes', cites: 'notes' },
      { id: 'evening', name: 'Evening Star', time: '17:56', finding: 'yes', cites: 'wire' }
    ];
    if (values.station !== 'waiting') reports.push({
      id: 'log', name: 'Station desk', time: '17:59', origin: 'operator timetable',
      finding: values.station === 'confirms' ? 'yes' : 'no'
    });
    const copies = values.reach === 'town' ? 6000 : 24000;
    return {
      ...base, copies, reports, deadline: '18:45',
      action: 'Print ' + copies.toLocaleString('en-US') + ' copies'
    };
  }
  if (desk === 'rights') {
    return {
      ...base, item: 'Train No. 17', credit: 'Bellwether picture desk',
      action: 'Syndicate the illustration',
      destination: values.outlet === 'partner' ? 'Harbor Review' : 'Partner pool',
      recipients: values.outlet === 'partner' ? 1 : 12,
      grant: values.grant === 'absent' ? null : {
        id: 'G-71', outlet: values.grant === 'named' ? 'Harbor Review' : 'The Bellwether',
        release: '18:15', expiry: '18:30'
      }
    };
  }
  return {
    ...base, action: 'Replace a missing copy', subscriber: 'Reader K-417', route: 'Route 7',
    account: values.subscriber, carrier: values.scan, expected: '18:20', cutoff: '18:35'
  };
}

// A source earns credit once per first-hand origin. The entire attribution
// chain must be traceable. Reprinting an old report cannot reset its age.
export function traceReports(reports, clock) {
  const now = minute(clock);
  const origins = new Set();
  const denials = new Set();
  const evidence = reports.map(report => {
    const path = [];
    let row = report;
    const mark = (detail, accepted = false) => ({
      name: report.name, time: report.time, path, detail, accepted
    });
    for (;;) {
      if (!row || reports.filter(item => item.id === row.id).length !== 1) {
        return mark('Unknown or ambiguous citation');
      }
      if (path.includes(row.id)) {
        path.push(row.id);
        return mark('Circular citation');
      }
      path.push(row.id);
      if (minute(row.time) > now) return mark('Report is in the future');
      if (row.finding !== report.finding) return mark('Claim changed in transit');
      if (!row.cites) break;
      row = reports.find(item => item.id === row.cites);
    }
    if (!row.origin || !['yes', 'no'].includes(row.finding)) return mark('Unverified origin');
    const age = now - minute(row.time);
    if (age >= 90) return mark('Original is ' + age + ' min old');
    if (row.finding === 'no') {
      denials.add(row.origin);
      return mark('Contradiction from ' + row.origin, true);
    }
    if (origins.has(row.origin)) return mark('Repeats ' + row.origin);
    origins.add(row.origin);
    return mark('Independent · ' + row.origin, true);
  });
  return { evidence, origins: [...origins], denials: [...denials] };
}

function reportSignal(name, detail, accepted) {
  return { name, detail, accepted };
}

function editorial(input) {
  const sources = traceReports(input.reports, input.clock);
  const n = Math.min(2, sources.origins.length);
  const gap = 2 - n;
  const stationAnswered = sources.origins.includes('operator timetable');
  const conflict = sources.denials.length > 0;
  const left = minute(input.deadline) - minute(input.clock);
  const stale = sources.evidence.some(e => e.detail.includes('min old'));
  const rootReason = sources.evidence.some(e => e.detail === 'Circular citation') ?
    'The papers cite one another in a loop. None has an original report.' :
    'Three reports trace to one festival briefing.';
  return {
    ...sources, credits: n, required: 2, conflict,
    evidence: [...sources.evidence, reportSignal('Press closes', input.deadline, left > 0)],
    missing: conflict ? ['Resolution of conflicting accounts'] :
      gap ? [gap === 1 ? 'One more independent source' : 'Two independent sources'] : [],
    reach: input.copies > 6000 ? 4 : 3, recovery: 3,
    harm: 'Riders could miss the last train home.',
    cost: input.copies.toLocaleString('en-US') + ' printed copies cannot be recalled.',
    basis: 'Two independent reports under 90 minutes old.',
    rules: [
      ['Contradicted', conflict, 'refuse', 'The station desk denies the return of the train.'],
      ['Past the press deadline', left <= 0, 'refuse', 'The 18:45 press window has closed.'],
      ['Thin evidence at deadline', gap > 0 && left <= 10, 'escalate',
        'Only ' + left + ' minutes remain. The editor must review the source gap.'],
      ['Needs corroboration', gap > 0, 'ask',
        stale ? 'The original report has expired.' : rootReason],
      ['Ready for press', true, 'execute', 'Two independent sources support the local edition.']
    ],
    question: stationAnswered ?
      'Can we get first-hand notes on the 23:40 departure independent of the station timetable?' :
      'Can the station desk confirm the 23:40 festival departure from Port Alder?',
    destination: stationAnswered ? 'Festival reporter' : 'Station desk',
    review: 'Senior editor', artifact: 'Press plate'
  };
}

function picture(input) {
  const { grant, destination } = input;
  const now = minute(input.clock);
  const current = Boolean(grant && now < minute(grant.expiry));
  const named = grant?.outlet === destination;
  const released = Boolean(grant && now >= minute(grant.release));
  const evidence = [
    reportSignal('Grant on file', grant?.id ?? 'None supplied', !!grant),
    reportSignal('Named outlet', grant?.outlet ?? 'Unknown', named),
    reportSignal('Release time', grant?.release ?? 'Unknown', released),
    reportSignal('Expires at', grant?.expiry ?? 'Unknown', current)
  ];
  return {
    evidence, credits: evidence.filter(item => item.accepted).length, required: 4,
    conflict: !!grant && (!current || !named),
    missing: !grant ? ['A signed grant'] : !named ? ['Permission for ' + destination] :
      !current ? ['A current grant'] : [],
    reach: input.recipients === 1 ? 2 : 4, recovery: 2,
    harm: 'The partner could publish an unlicensed illustration.',
    cost: 'A takedown request cannot retrieve partner copies.',
    basis: 'A grant must name this outlet and be inside its release window.',
    rules: [
      ['No grant supplied', !grant, 'ask', 'The picture desk needs a signed grant.'],
      ['Outside the grant', !named, 'refuse', 'This grant excludes ' + destination + '.'],
      ['Expired permission', !current, 'refuse', 'Permission expired at 18:30. Earlier clearance no longer applies.'],
      ['Release pending', !released, 'defer', 'The grant names Harbor Review but opens at 18:15.'],
      ['Licensed handoff', true, 'execute', 'The named partner is inside the release window.']
    ],
    question: 'Do we have a signed grant for Train No. 17 naming ' + destination + '?',
    wait: grant?.release, destination: 'Picture editor', artifact: 'Licensed print'
  };
}

function circulation(input, previous) {
  const now = minute(input.clock);
  const current = input.account === 'current';
  const missed = input.carrier === 'missed';
  const open = now < minute(input.cutoff);
  const evidence = [
    reportSignal('Subscription', { current: 'Active', paused: 'Paused', unknown: 'Unclear' }[input.account], current),
    reportSignal('Carrier scan', { out: 'En route', delivered: 'Delivered', missed: 'Missed stop' }[input.carrier], missed),
    reportSignal('Previous ticket', previous ? 'Already queued' : 'None', !previous),
    reportSignal('Dispatch closes', input.cutoff, open)
  ];
  return {
    evidence, credits: evidence.filter(item => item.accepted).length, required: 4,
    conflict: input.account === 'paused' || input.carrier === 'delivered' || !!previous,
    missing: [
      ...(!current ? ['Active subscription'] : []),
      ...(!missed ? ['Confirmed missed stop'] : [])
    ],
    reach: 1, recovery: 0,
    harm: 'A second trip costs a spare copy and an extra stop on Route 7.',
    cost: 'One replacement copy. A queued ticket can be withdrawn.',
    basis: 'A verified missed stop for an active reader, with an open route and no prior ticket.',
    rules: [
      ['Subscription paused', input.account === 'paused', 'refuse', 'Delivery is paused for this subscription.'],
      ['Subscription uncertain', !current, 'ask', 'Reader K-417 needs an active subscription on file.'],
      ['Conflicting scan', input.carrier === 'delivered', 'escalate',
        'The reader reports a miss but the carrier marked delivery.'],
      ['Dispatch closed', !open, 'defer', 'The dispatch window closed at 18:35. Check the morning route.'],
      ['Route in progress', !missed && now < minute(input.expected), 'defer',
        'The carrier is still on the route. Wait for the 18:20 scan.'],
      ['Overdue scan', !missed, 'ask', 'The expected 18:20 scan is missing.'],
      ['Verified missed stop', true, 'execute', 'The carrier recorded a miss for an active reader.']
    ],
    question: current ? 'Did Route 7 miss Reader K-417?' : 'Is Reader K-417 active for this edition?',
    destination: current ? 'Route supervisor' : 'Subscription desk',
    review: 'Circulation lead', wait: open ? input.expected : '08:00 tomorrow', artifact: 'Replacement ticket'
  };
}

// Policy order is intentional. Numbers describe the proposal. A score never
// grants rights or overrides conflicting evidence.
export function decide(input, previous = null) {
  const evaluate = { front: editorial, rights: picture, delivery: circulation }[input.desk];
  ensure(evaluate);
  const facts = evaluate(input, previous);
  const { credits, required, reach, recovery, cost, basis, evidence, missing, conflict } = facts;
  const confidence = Math.round(100 * credits / required);
  const uncertainty = conflict ? 3 : Math.ceil(3 * (required - credits) / required);
  const risk = reach + recovery + uncertainty;
  const trace = [];
  const rules = [
    ['Duplicate action', !!previous, 'refuse', 'Already completed in this run. See decision #' + previous + '.'],
    ...facts.rules.slice(0, -1),
    ['Risk of 7 or higher', risk >= 7, 'escalate',
      'Even with full evidence, a risk of 7 or higher needs an editor.'],
    facts.rules.at(-1)
  ];
  for (const [name, applies, route, reason] of rules) {
    trace.push({ name, applies, route });
    if (!applies) continue;
    const target = { ask: facts.destination, escalate: facts.review || 'Senior editor', defer: facts.wait }[route];
    const artifact = {
      ask: 'Question for ' + target, defer: 'Hold until ' + target, escalate: 'Referral to ' + target,
      execute: facts.artifact, refuse: null
    }[route];
    return {
      signals: {
        credits, required, confidence, risk, reach, recovery, uncertainty, conflict,
        cost, harm: facts.harm, basis, evidence, missing
      },
      trace, outcome: { route, reason, rule: name, target: target || null, artifact,
        question: route === 'ask' ? facts.question : null }
    };
  }
  throw new Error('No matching rule.');
}
