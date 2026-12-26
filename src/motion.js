// The teaching timeline runs from zero to one. Angles are in degrees.
export const FIRST_STATION = 2;
const clamp = x => Math.max(0, Math.min(1, x));
function ramp(t, start, end) {
  const u = clamp((t - start) / (end - start));
  return u * u * (3 - 2 * u);
}

function train(t, start, end, count) {
  const span = (end - start) / count;
  let steps = 0;
  for (let i=0; i<count; i++) {
    steps += ramp(t, start + span * (i + .16), start + span * (i + .90));
  }
  return steps;
}

function phase(steps) {
  // The next port can be named before the tracked pocket aligns with it.
  const n = FIRST_STATION + Math.ceil(steps);
  const station = Number.isInteger(steps) ? n : null;
  const label = (station === null ? '转至 ' : '工位 ') + String(n).padStart(2, '0');
  return {station, label};
}

export function pose(value, detail = false) {
  const u = clamp(value);
  const t = detail ? 0.03 + 0.94 * u : u;
  const steps = train(t, .23, .44, 1) + train(t, .56, .77, 1);
  const left = .023 * (ramp(t, .03, .11) - ramp(t, .13, .21));
  const right = .023 * (ramp(t, .79, .87) - ramp(t, .89, .97));
  const {station, label: position} = phase(steps);
  const label = t <= .23 ? '02 起折' : t >= .77 ? '04 收边' : position;
  return {turn: -45 * steps, left, right, station, label};
}

// Transforms are relative to each mesh in the closed GLB. Distances are in metres.
export function transform(part, gap, state = null) {
  if (state && gap !== 0) throw new RangeError('Close the assembly before playback');
  const {role, side, angle, station, index} = part;
  const k = gap * 1.5;
  const rad = deg => Math.PI * deg / 180;
  const turn = state?.turn ?? 0;
  const at = (x=0, y=0, z=0, spin=turn) => ({xyz:[x,y,z], spin:rad(spin), stretch:1});
  const along = (a, r, z=0, spin=turn) => at(r*Math.cos(rad(a)),r*Math.sin(rad(a)),z,spin);
  switch (role) {
    case 'shaft': case 'end': return at(0,0,.205*k);
    case 'hub': case 'collar': return at(0,0,-.105*k);
    case 'plate': case 'studs': case 'trim': case 'bolts': return at(0,0,side*.350*k);
    case 'divider': return at();
    case 'pocket': case 'caps': return along(angle,.103*k);
    case 'sample': case 'strip': return along(angle,.186*k);
    case 'guide': return at(0,0,side*.435*k,0);
    case 'blade': {
      const stroke = index === 1 ? state?.right : index === 3 ? state?.left : 0;
      return along(angle,.238*k-(stroke ?? 0),0,0);
    }
    default: throw new Error('Unknown part ' + role);
  }
}
