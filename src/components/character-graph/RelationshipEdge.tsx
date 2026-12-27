import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react'
import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { useGraphFocus } from './graph-context'

export type RelationshipEdgeData = {
  label: string
  groupId: string
  groupLabel: string
}

export type RelationshipFlowEdge = Edge<RelationshipEdgeData, 'relationship'>

type Point = {
  x: number
  y: number
}

function getAvatarCenter(
  node: ReturnType<typeof useInternalNode> | undefined,
  avatarSize: number,
): Point | null {
  if (!node) return null
  const width = node.measured.width
  if (!width) return null

  return {
    x: node.internals.positionAbsolute.x + width / 2,
    y: node.internals.positionAbsolute.y + avatarSize / 2,
  }
}

function getEdgeGeometry(
  sourceNode: ReturnType<typeof useInternalNode> | undefined,
  targetNode: ReturnType<typeof useInternalNode> | undefined,
  source: string,
  target: string,
  avatarSize: number,
  fallback: { sourceX: number; sourceY: number; targetX: number; targetY: number },
) {
  const sourceCenter = getAvatarCenter(sourceNode, avatarSize)
  const targetCenter = getAvatarCenter(targetNode, avatarSize)

  if (!sourceCenter || !targetCenter) {
    const midX = (fallback.sourceX + fallback.targetX) / 2
    const midY = (fallback.sourceY + fallback.targetY) / 2
    return {
      path: `M ${fallback.sourceX} ${fallback.sourceY} L ${fallback.targetX} ${fallback.targetY}`,
      labelX: midX,
      labelY: midY,
    }
  }

  const dx = targetCenter.x - sourceCenter.x
  const dy = targetCenter.y - sourceCenter.y
  const distance = Math.hypot(dx, dy)

  if (distance < 0.5) {
    return {
      path: `M ${sourceCenter.x} ${sourceCenter.y} L ${targetCenter.x} ${targetCenter.y}`,
      labelX: sourceCenter.x,
      labelY: sourceCenter.y,
    }
  }

  const ux = dx / distance
  const uy = dy / distance
  const radius = avatarSize / 2 + 4
  const startX = sourceCenter.x + ux * radius
  const startY = sourceCenter.y + uy * radius
  const endX = targetCenter.x - ux * radius
  const endY = targetCenter.y - uy * radius

  const midX = (startX + endX) / 2
  const midY = (startY + endY) / 2
  const bend = Math.min(46, Math.max(10, distance * 0.07)) * (source < target ? 1 : -1)
  const controlX = midX - uy * bend
  const controlY = midY + ux * bend

  return {
    path: `M ${startX.toFixed(2)} ${startY.toFixed(2)} Q ${controlX.toFixed(2)} ${controlY.toFixed(2)} ${endX.toFixed(2)} ${endY.toFixed(2)}`,
    labelX: 0.25 * startX + 0.5 * controlX + 0.25 * endX,
    labelY: 0.25 * startY + 0.5 * controlY + 0.25 * endY,
  }
}

export function RelationshipEdge(props: EdgeProps<RelationshipFlowEdge>) {
  const { id, source, target, sourceX, sourceY, targetX, targetY, data } = props
  const focus = useGraphFocus()
  const sourceNode = useInternalNode(source)
  const targetNode = useInternalNode(target)

  const groupId = data?.groupId ?? 'default'
  const { path, labelX, labelY } = getEdgeGeometry(
    sourceNode,
    targetNode,
    source,
    target,
    focus.avatarSize,
    { sourceX, sourceY, targetX, targetY },
  )

  const isHighlighted = focus.hasFocus && focus.activeEdgeIds.has(id)
  const isDimmed = focus.hasFocus && !isHighlighted
  const isFocusEdge = focus.focusEdgeId === id

  const handlePointerEnter = (event: ReactPointerEvent<SVGPathElement>) => {
    event.stopPropagation()
    focus.onEdgeHover(id)
  }

  const handlePointerLeave = (event: ReactPointerEvent<SVGPathElement>) => {
    event.stopPropagation()
    focus.onEdgeHover(null)
  }

  const handleClick = (event: ReactMouseEvent<SVGPathElement>) => {
    event.stopPropagation()
    focus.onEdgePin(id)
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={0}
        className={`relationship-edge relationship-edge--${groupId}${
          isHighlighted ? ' is-highlighted' : ''
        }${isDimmed ? ' is-dimmed' : ''}`}
      />
      <path
        d={path}
        className="relationship-edge__hit"
        fill="none"
        stroke="transparent"
        strokeWidth={22}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      />
      {isFocusEdge && data ? (
        <EdgeLabelRenderer>
          <div
            className={`relationship-edge__label-wrap relationship-edge__label-wrap--${groupId} is-focused`}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            <div className="relationship-edge__label">
              <span className="relationship-edge__label-kind">{data.groupLabel}</span>
              <span className="relationship-edge__label-text">{data.label}</span>
            </div>
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  )
}
