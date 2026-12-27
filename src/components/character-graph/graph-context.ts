import { createContext, useContext } from 'react'

export type GraphFocusContextValue = {
  avatarSize: number
  focusNodeId: string | null
  focusEdgeId: string | null
  activeNodeIds: ReadonlySet<string>
  activeEdgeIds: ReadonlySet<string>
  hasFocus: boolean
  hasLayer: boolean
  participatingNodeIds: ReadonlySet<string>
  onEdgeHover: (edgeId: string | null) => void
  onEdgePin: (edgeId: string) => void
}

export const GraphFocusContext = createContext<GraphFocusContextValue | null>(null)

export function useGraphFocus(): GraphFocusContextValue {
  const value = useContext(GraphFocusContext)
  if (!value) {
    throw new Error('useGraphFocus must be used inside CharacterGraph')
  }
  return value
}
