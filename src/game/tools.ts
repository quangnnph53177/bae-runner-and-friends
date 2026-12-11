export const tools = {
  magnet: { name: 'Energy Magnet', cost: 20, duration: 5, detail: 'Pulls nearby Energy toward you for 5 seconds.' },
  slowmo: { name: 'Slow-Mo', cost: 25, duration: 3, detail: 'Slows the run for 3 seconds to help you time a jump or slide.' },
} as const

export type ToolId = keyof typeof tools
export const toolIds = ['magnet', 'slowmo'] as const satisfies readonly ToolId[]
export const MAGNET_RADIUS = 108
