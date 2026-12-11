export const GROUND = 375

export const SECTION_LENGTH = 2100
type Point = readonly [distance: number, elevation: number]
type Section = { name: string; light: string; sky: string; profile: readonly Point[]; trail?: readonly number[] }

const sections: readonly Section[] = [
  {
    name: 'Neon Rooftops',
    light: '#63dbe6',
    sky: '#552553',
    profile: [[0, 0], [1210, 0], [1450, -58], [1740, -58], [1980, 0], [SECTION_LENGTH, 0]],
  },
  {
    name: 'Skybridge',
    light: '#d2a2ff',
    sky: '#382d64',
    profile: [[0, 0], [310, -76], [920, -76], [1220, -28], [1710, -28], [1960, 0], [SECTION_LENGTH, 0]],
  },
  {
    name: 'Flood Canal',
    light: '#6df6d0',
    sky: '#1e4d5c',
    profile: [[0, 0], [300, 54], [800, 54], [1060, 12], [1450, 12], [1720, -24], [1850, -24], [SECTION_LENGTH, 0]],
    trail: [120, 164, 208, 252],
  },
  {
    name: 'Lower Deck',
    light: '#ffad91',
    sky: '#633746',
    profile: [[0, 0], [290, 36], [840, 36], [1120, -20], [1700, -20], [1940, 0], [SECTION_LENGTH, 0]],
  },
  {
    name: 'Garden Terraces',
    light: '#a8fb91',
    sky: '#244f4c',
    profile: [[0, 0], [230, -38], [570, -38], [790, -87], [1180, -87], [1490, -34], [1810, -34], [SECTION_LENGTH, 0]],
    trail: [615, 658, 701, 744],
  },
  {
    name: 'Rail Yard',
    light: '#ffbb64',
    sky: '#633a39',
    profile: [[0, 0], [330, -65], [690, -65], [990, 46], [1330, 46], [1630, -22], [1860, -22], [SECTION_LENGTH, 0]],
    trail: [754, 797, 840, 883],
  },
  {
    name: 'Reactor Ridge',
    light: '#ff80be',
    sky: '#682e59',
    profile: [[0, 0], [340, -100], [710, -100], [980, -47], [1280, -47], [1530, -92], [1840, -92], [SECTION_LENGTH, 0]],
    trail: [130, 173, 216, 259, 302],
  },
]

export function sectionAt(distance: number) {
  return sections[Math.floor(Math.max(0, distance) / SECTION_LENGTH) % sections.length]!
}

export function heightAt(distance: number) {
  const { profile } = sectionAt(distance)
  const position = Math.max(0, distance) % SECTION_LENGTH
  const end = profile.findIndex(([point]) => point > position)
  const [from, startHeight] = profile[end - 1]!
  const [to, endHeight] = profile[end]!
  const progress = (position - from) / (to - from)
  const slope = progress * progress * (3 - 2 * progress)
  return GROUND + startHeight + (endHeight - startHeight) * slope
}
