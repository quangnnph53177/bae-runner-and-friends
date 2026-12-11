export const rides = {
  foot: { name: 'On foot', cost: 0, detail: 'Standard jump and slide.' },
  skateboard: { name: 'Neon Skateboard', cost: 15, detail: 'Jump higher over rooftop hazards.', jumpScale: 1.12 },
  streetBoard: { name: 'Neon Street Board', cost: 15, detail: 'Jump higher on a pink kicktail board.', jumpScale: 1.12 },
  longboard: { name: 'Amber Longboard', cost: 15, detail: 'Jump higher on a long downhill deck.', jumpScale: 1.12 },
  bike: { name: 'Hover Bike', cost: 40, detail: 'A shield absorbs one hit each run.' },
  driftCoupe: { name: 'Drift Coupe', cost: 45, detail: 'Low electric coupe with standard jump and slide.' },
  rallyBuggy: { name: 'Rally Buggy', cost: 50, detail: 'Open-cage buggy with standard jump and slide.' },
  cafeRacer: { name: 'Electric Cafe Racer', cost: 30, detail: 'Low street motorcycle with standard jump and slide.' },
  dirtBike: { name: 'Electric Dirt Bike', cost: 30, detail: 'High-fender motorcycle with standard jump and slide.' },
  bmx: { name: 'Freestyle BMX', cost: 18, detail: 'Compact pedal bike with standard jump and slide.' },
  roadBike: { name: 'Road Racing Bike', cost: 18, detail: 'Drop-bar pedal bike with standard jump and slide.' },
} as const

export type RideId = keyof typeof rides

export const rideGroups: ReadonlyArray<{ title: string; rides: readonly Exclude<RideId, 'foot'>[] }> = [
  { title: 'Skateboards', rides: ['skateboard', 'streetBoard', 'longboard'] },
  { title: 'Cars', rides: ['driftCoupe', 'rallyBuggy'] },
  { title: 'Motorcycles', rides: ['bike', 'cafeRacer', 'dirtBike'] },
  { title: 'Bicycles', rides: ['bmx', 'roadBike'] },
]

export const rideIds: readonly RideId[] = ['foot', ...rideGroups.flatMap(({ rides }) => rides)]
