import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force'

const INTERACTION_ALPHA = 0.25
const SETTLE_ALPHA = 0.02

export type CharacterLayoutMetrics = {
  avatar: number
  nodeWidth: number
  nodeHeight: number
  labelHeight: number
  gap: number
  nameSize: number
  paddingX: number
  paddingY: number
  columns: number
  rows: number
  cellWidth: number
  cellHeight: number
}

export type NodePosition = {
  x: number
  y: number
}

export type LayoutMode = 'grid' | 'relationships'

export type LayoutLink = {
  source: number
  target: number
}

const TABLET_MIN = 640
const DESKTOP_MIN = 1200
const MIN_CELL_GAP = 8

/**
 * Card dimensions for the three responsive size tiers. `nodeHeight` is always
 * avatar + gap + labelHeight so the JS layout and the CSS box stay in sync.
 * Relationship mode uses slightly tighter cards to leave room for the network.
 */
export function getLayoutMetrics(
  width: number,
  mode: LayoutMode = 'grid',
): CharacterLayoutMetrics {
  if (width < TABLET_MIN) {
    if (mode === 'relationships') {
      return {
        avatar: 52,
        nodeWidth: 86,
        nodeHeight: 82,
        labelHeight: 24,
        gap: 6,
        nameSize: 10,
        paddingX: 8,
        paddingY: 32,
        columns: 3,
        rows: 7,
        cellWidth: 0,
        cellHeight: 0,
      }
    }

    return {
      avatar: 54,
      nodeWidth: 90,
      nodeHeight: 86,
      labelHeight: 26,
      gap: 6,
      nameSize: 10,
      paddingX: 10,
      paddingY: 48,
      columns: 3,
      rows: 7,
      cellWidth: 0,
      cellHeight: 0,
    }
  }

  if (width < DESKTOP_MIN) {
    if (mode === 'relationships') {
      return {
        avatar: 68,
        nodeWidth: 110,
        nodeHeight: 102,
        labelHeight: 26,
        gap: 8,
        nameSize: 12,
        paddingX: 16,
        paddingY: 36,
        columns: 4,
        rows: 6,
        cellWidth: 0,
        cellHeight: 0,
      }
    }

    return {
      avatar: 76,
      nodeWidth: 124,
      nodeHeight: 114,
      labelHeight: 30,
      gap: 8,
      nameSize: 12,
      paddingX: 18,
      paddingY: 52,
      columns: 4,
      rows: 6,
      cellWidth: 0,
      cellHeight: 0,
    }
  }

  if (mode === 'relationships') {
    return {
      avatar: 80,
      nodeWidth: 126,
      nodeHeight: 116,
      labelHeight: 28,
      gap: 8,
      nameSize: 13,
      paddingX: 24,
      paddingY: 40,
      columns: 7,
      rows: 3,
      cellWidth: 0,
      cellHeight: 0,
    }
  }

  return {
    avatar: 96,
    nodeWidth: 148,
    nodeHeight: 140,
    labelHeight: 34,
    gap: 10,
    nameSize: 14,
    paddingX: 28,
    paddingY: 56,
    columns: 7,
    rows: 3,
    cellWidth: 0,
    cellHeight: 0,
  }
}

type Grid = {
  columns: number
  rows: number
  cellWidth: number
  cellHeight: number
}

/**
 * Picks the column/row count that fills the given rectangle most evenly while
 * keeping every card inside its own cell. The winner is the grid whose
 * tightest cell has the most breathing room relative to the card.
 */
export function chooseGrid(
  count: number,
  width: number,
  height: number,
  metrics: CharacterLayoutMetrics,
): Grid {
  const availableWidth = width - metrics.paddingX * 2
  const availableHeight = height - metrics.paddingY * 2
  const minCellWidth = metrics.nodeWidth + MIN_CELL_GAP
  const minCellHeight = metrics.nodeHeight + MIN_CELL_GAP

  let best: (Grid & { score: number }) | null = null

  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns)
    const cellWidth = availableWidth / columns
    const cellHeight = availableHeight / rows

    if (cellWidth < minCellWidth || cellHeight < minCellHeight) continue

    const slackX = cellWidth / metrics.nodeWidth
    const slackY = cellHeight / metrics.nodeHeight
    const emptyRatio = (columns * rows - count) / (columns * rows)
    const score = Math.min(slackX, slackY) - emptyRatio * 0.05

    if (best === null || score > best.score) {
      best = { columns, rows, cellWidth, cellHeight, score }
    }
  }

  if (best !== null) {
    return {
      columns: best.columns,
      rows: best.rows,
      cellWidth: best.cellWidth,
      cellHeight: best.cellHeight,
    }
  }

  // Very small viewports: fall back to the grid that keeps cards closest to
  // their natural size.
  let fallbackColumns = Math.max(1, Math.min(count, Math.floor(availableWidth / metrics.nodeWidth)))
  let fallbackRows = Math.ceil(count / fallbackColumns)
  let fallbackCellHeight = availableHeight / fallbackRows

  if (fallbackCellHeight < metrics.nodeHeight) {
    fallbackRows = Math.max(1, Math.floor(availableHeight / metrics.nodeHeight))
    fallbackColumns = Math.min(count, Math.ceil(count / fallbackRows))
    fallbackRows = Math.ceil(count / fallbackColumns)
    fallbackCellHeight = availableHeight / fallbackRows
  }

  return {
    columns: fallbackColumns,
    rows: fallbackRows,
    cellWidth: availableWidth / fallbackColumns,
    cellHeight: fallbackCellHeight,
  }
}

/**
 * Spreads `count` cards evenly across a rectangle. Rows run edge to edge and
 * any short rows are centred, so the composition follows the canvas aspect
 * ratio instead of a fixed arrangement.
 */
export function layoutCharacterNodes(
  count: number,
  width: number,
  height: number,
  metrics: CharacterLayoutMetrics,
): NodePosition[] {
  if (count <= 0 || width <= 0 || height <= 0) return []

  const { rows, cellWidth, cellHeight } = chooseGrid(count, width, height, metrics)
  const positions: NodePosition[] = []

  let rowStart = 0
  for (let row = 0; row < rows; row += 1) {
    const rowEnd = Math.round(((row + 1) * count) / rows)
    const rowCount = rowEnd - rowStart
    const centerY = metrics.paddingY + cellHeight * (row + 0.5)

    for (let column = 0; column < rowCount; column += 1) {
      const centerX = width / 2 + (column - (rowCount - 1) / 2) * cellWidth
      positions[rowStart + column] = {
        x: Math.round(centerX - metrics.nodeWidth / 2),
        y: Math.round(centerY - metrics.nodeHeight / 2),
      }
    }

    rowStart = rowEnd
  }

  return positions
}

type ForceNode = SimulationNodeDatum & {
  index: number
  x: number
  y: number
  seedX: number
  seedY: number
}

type ForceLink = SimulationLinkDatum<ForceNode> & {
  source: number
  target: number
}

export type RelationshipForceSession = {
  pin: (index: number, position: NodePosition) => void
  beginInteraction: () => void
  endInteraction: () => void
  onTick: (listener: () => void) => void
  onEnd: (listener: () => void) => void
  positions: () => NodePosition[]
  stop: () => void
}

type ForceContext = {
  nodes: ForceNode[]
  simulation: ReturnType<typeof forceSimulation<ForceNode>>
  halfWidth: number
  halfHeight: number
}

/**
 * Keeps unpinned nodes inside the padded canvas. Implemented as a d3-force
 * force so it runs inside the standard simulation loop.
 */
function forceBounds(minX: number, maxX: number, minY: number, maxY: number) {
  let nodes: ForceNode[] = []

  const force = () => {
    for (const node of nodes) {
      if (node.fx != null) continue

      if (node.x < minX) {
        node.x = minX
        if ((node.vx ?? 0) < 0) node.vx = 0
      } else if (node.x > maxX) {
        node.x = maxX
        if ((node.vx ?? 0) > 0) node.vx = 0
      }

      if (node.y < minY) {
        node.y = minY
        if ((node.vy ?? 0) < 0) node.vy = 0
      } else if (node.y > maxY) {
        node.y = maxY
        if ((node.vy ?? 0) > 0) node.vy = 0
      }
    }
  }

  force.initialize = (nextNodes: ForceNode[]) => {
    nodes = nextNodes
  }

  return force
}

function createForceContext(
  count: number,
  links: LayoutLink[],
  width: number,
  height: number,
  metrics: CharacterLayoutMetrics,
  initialPositions?: NodePosition[],
): ForceContext | null {
  if (count <= 0 || width <= 0 || height <= 0) return null

  const forceLinks: ForceLink[] = links
    .filter(
      (link) =>
        link.source !== link.target &&
        link.source >= 0 &&
        link.source < count &&
        link.target >= 0 &&
        link.target < count,
    )
    .map((link) => ({ source: link.source, target: link.target }))

  if (forceLinks.length === 0) return null

  const startPositions =
    initialPositions && initialPositions.length === count
      ? initialPositions
      : layoutCharacterNodes(count, width, height, metrics)
  if (startPositions.length === 0) return null

  const halfWidth = metrics.nodeWidth / 2
  const halfHeight = metrics.nodeHeight / 2
  const minCenterX = metrics.paddingX + halfWidth
  const maxCenterX = Math.max(minCenterX, width - metrics.paddingX - halfWidth)
  const minCenterY = metrics.paddingY + halfHeight
  const maxCenterY = Math.max(minCenterY, height - metrics.paddingY - halfHeight)

  const nodes: ForceNode[] = startPositions.map((position, index) => {
    const x = position.x + halfWidth
    const y = position.y + halfHeight
    return { index, x, y, seedX: x, seedY: y }
  })

  const collisionRadius = Math.hypot(halfWidth, halfHeight) + Math.max(10, metrics.gap)
  const idealDistance = collisionRadius * 2 * 1.35

  const simulation = forceSimulation<ForceNode>(nodes)
    .stop()
    .alphaMin(SETTLE_ALPHA)
    .force(
      'link',
      forceLink<ForceNode, ForceLink>(forceLinks)
        .distance(idealDistance)
        .strength(0.04),
    )
    .force(
      'charge',
      forceManyBody<ForceNode>()
        .strength(-40)
        .distanceMax(Math.max(width, height)),
    )
    .force(
      'collide',
      forceCollide<ForceNode>()
        .radius(collisionRadius)
        .strength(1)
        .iterations(2),
    )
    .force(
      'x',
      forceX<ForceNode>((node) => node.seedX).strength(0.025),
    )
    .force(
      'y',
      forceY<ForceNode>((node) => node.seedY).strength(0.025),
    )
    .force('bounds', forceBounds(minCenterX, maxCenterX, minCenterY, maxCenterY))

  return { nodes, simulation, halfWidth, halfHeight }
}

/**
 * A reusable d3-force simulation for a relationship layer. Link springs,
 * charge repulsion, and collision keep connected people near each other while
 * anchor forces preserve the canvas-shaped spread. Interactive drags pin the
 * moved card and let d3-force's own timer drive the remaining nodes.
 */
export function createRelationshipForceSession(
  count: number,
  links: LayoutLink[],
  width: number,
  height: number,
  metrics: CharacterLayoutMetrics,
  initialPositions?: NodePosition[],
): RelationshipForceSession | null {
  const context = createForceContext(count, links, width, height, metrics, initialPositions)
  if (!context) return null

  const { nodes, simulation, halfWidth, halfHeight } = context
  const positions = () =>
    nodes.map((node) => ({
      x: node.x - halfWidth,
      y: node.y - halfHeight,
    }))

  return {
    pin(index, position) {
      const node = nodes[index]
      if (!node) return
      node.fx = position.x + halfWidth
      node.fy = position.y + halfHeight
    },
    beginInteraction() {
      simulation.alphaTarget(INTERACTION_ALPHA)
      simulation.alpha(INTERACTION_ALPHA)
      simulation.restart()
    },
    endInteraction() {
      simulation.alphaTarget(0)
      if (simulation.alpha() > 0.15) simulation.alpha(0.15)
    },
    onTick(listener) {
      simulation.on('tick', listener)
    },
    onEnd(listener) {
      simulation.on('end', listener)
    },
    positions,
    stop: () => simulation.stop(),
  }
}

/**
 * Relationship-aware layout built with d3-force. The even grid is used as the
 * deterministic starting state, then the simulation settles the graph before
 * the first paint.
 */
export function layoutRelationshipNodes(
  count: number,
  links: LayoutLink[],
  width: number,
  height: number,
  metrics: CharacterLayoutMetrics,
): NodePosition[] {
  const context = createForceContext(count, links, width, height, metrics)
  if (!context) return layoutCharacterNodes(count, width, height, metrics)

  context.simulation.tick(300)
  const positions = context.nodes.map((node) => ({
    x: Math.round(node.x - context.halfWidth),
    y: Math.round(node.y - context.halfHeight),
  }))
  context.simulation.stop()
  return positions
}
