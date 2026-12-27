import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Node,
  type NodeProps,
  type OnNodeDrag,
  type OnNodesChange,
  type ReactFlowInstance,
} from '@xyflow/react'
import { RotateCcw } from 'lucide-react'
import '@xyflow/react/style.css'
import './character-graph.css'
import { characterBySlug, characterIndexBySlug, characters } from './characters'
import { GraphFocusContext, useGraphFocus, type GraphFocusContextValue } from './graph-context'
import {
  createRelationshipForceSession,
  getLayoutMetrics,
  layoutCharacterNodes,
  layoutRelationshipNodes,
  type LayoutLink,
  type LayoutMode,
  type NodePosition,
  type RelationshipForceSession,
} from './layout'
import { RelationshipEdge, type RelationshipFlowEdge } from './RelationshipEdge'
import { relationshipGroups, type RelationshipGroup } from './relationships'

type CharacterNodeData = {
  name: string
  avatar: string
}

type CharacterFlowNode = Node<CharacterNodeData, 'character'>

type GraphStyle = CSSProperties & Record<`--char-${string}`, string>

type ForceDragState = {
  nodeId: string
  session: RelationshipForceSession
  dragging: boolean
}

function CharacterNode({ id, data, selected }: NodeProps<CharacterFlowNode>) {
  const focus = useGraphFocus()
  const dimmed = focus.hasFocus
    ? !focus.activeNodeIds.has(id)
    : focus.hasLayer && !focus.participatingNodeIds.has(id)

  return (
    <div
      className="character-node"
      data-selected={selected ? 'true' : 'false'}
      data-dimmed={dimmed ? 'true' : 'false'}
    >
      <div className="character-node__avatar">
        <img
          src={data.avatar}
          alt=""
          width={512}
          height={768}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      </div>
      <span className="character-node__name">{data.name}</span>
      <Handle
        type="source"
        position={Position.Top}
        className="character-node__handle"
        isConnectable={false}
      />
      <Handle
        type="target"
        position={Position.Top}
        className="character-node__handle"
        isConnectable={false}
      />
    </div>
  )
}

const nodeTypes = {
  character: CharacterNode,
}

const edgeTypes = {
  relationship: RelationshipEdge,
}

function getGroupLinks(group: RelationshipGroup | null): LayoutLink[] {
  if (!group) return []

  return group.relationships.flatMap((relationship) => {
    const source = characterIndexBySlug.get(relationship.source)
    const target = characterIndexBySlug.get(relationship.target)
    return source === undefined || target === undefined ? [] : [{ source, target }]
  })
}

function buildNodes(
  width: number,
  height: number,
  mode: LayoutMode,
  links: LayoutLink[],
  previous: CharacterFlowNode[] = [],
): CharacterFlowNode[] {
  const metrics = getLayoutMetrics(width, mode)
  const positions =
    mode === 'relationships'
      ? layoutRelationshipNodes(characters.length, links, width, height, metrics)
      : layoutCharacterNodes(characters.length, width, height, metrics)
  const previousById = new Map(previous.map((node) => [node.id, node]))

  return characters.map((character, index) => {
    const existing = previousById.get(character.slug)
    return {
      id: character.slug,
      type: 'character',
      position: positions[index],
      data: {
        name: character.name,
        avatar: character.avatar,
      },
      ariaLabel: `${character.name} — ${character.role}`,
      selected: existing?.selected ?? false,
    }
  })
}

export function CharacterGraph() {
  const containerRef = useRef<HTMLDivElement>(null)
  const flowRef = useRef<ReactFlowInstance<CharacterFlowNode, RelationshipFlowEdge> | null>(null)
  const lastSizeRef = useRef({ width: 0, height: 0 })
  const forceDragRef = useRef<ForceDragState | null>(null)
  const layoutConfigRef = useRef<{ mode: LayoutMode; links: LayoutLink[] }>({
    mode: 'grid',
    links: [],
  })
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [nodes, setNodes] = useState<CharacterFlowNode[]>([])
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [pinnedEdgeId, setPinnedEdgeId] = useState<string | null>(null)

  const activeGroup = activeGroupId
    ? (relationshipGroups.find((group) => group.id === activeGroupId) ?? null)
    : null
  const layoutMode: LayoutMode = activeGroup ? 'relationships' : 'grid'
  const metrics = useMemo(() => getLayoutMetrics(size.width, layoutMode), [size.width, layoutMode])
  const groupLinks = useMemo(() => getGroupLinks(activeGroup), [activeGroup])
  const relationships = useMemo(() => activeGroup?.relationships ?? [], [activeGroup])
  const visibleRelationshipById = useMemo(
    () => new Map(relationships.map((relationship) => [relationship.id, relationship])),
    [relationships],
  )

  const edges = useMemo<RelationshipFlowEdge[]>(
    () =>
      relationships.map((relationship) => ({
        id: relationship.id,
        source: relationship.source,
        target: relationship.target,
        type: 'relationship',
        data: {
          label: relationship.label,
          groupId: activeGroup?.id ?? 'default',
          groupLabel: activeGroup?.label ?? '',
        },
        selectable: false,
      })),
    [activeGroup, relationships],
  )

  useLayoutEffect(() => {
    layoutConfigRef.current = { mode: layoutMode, links: groupLinks }
  }, [layoutMode, groupLinks])

  const stopForceDrag = useCallback(() => {
    const active = forceDragRef.current
    if (!active) return
    active.session.stop()
    forceDragRef.current = null
  }, [])

  const startForceDrag = useCallback(
    (nodeId: string, position: NodePosition) => {
      if (layoutMode !== 'relationships' || size.width <= 0 || size.height <= 0) return

      const index = characterIndexBySlug.get(nodeId)
      if (index === undefined) return

      const current = flowRef.current?.getNodes() ?? []
      if (current.length === 0) return
      const nodeById = new Map(current.map((node) => [node.id, node]))
      const initialPositions = characters.map((character) => {
        const node = nodeById.get(character.slug)
        return node ? { x: node.position.x, y: node.position.y } : { x: 0, y: 0 }
      })

      const session = createRelationshipForceSession(
        characters.length,
        groupLinks,
        size.width,
        size.height,
        metrics,
        initialPositions,
      )
      if (!session) return

      session.pin(index, position)

      const updateNodes = () => {
        const active = forceDragRef.current
        if (!active || active.session !== session) return

        const positions = session.positions()
        const positionBySlug = new Map(
          characters.map((character, characterIndex) => [
            character.slug,
            positions[characterIndex],
          ]),
        )

        setNodes((currentNodes) => {
          let changed = false
          const next = currentNodes.map((node) => {
            if (active.dragging && node.id === active.nodeId) return node
            const nextPosition = positionBySlug.get(node.id)
            if (!nextPosition) return node
            if (
              Math.abs(node.position.x - nextPosition.x) < 0.01 &&
              Math.abs(node.position.y - nextPosition.y) < 0.01
            ) {
              return node
            }
            changed = true
            return { ...node, position: nextPosition }
          })
          return changed ? next : currentNodes
        })
      }

      session.onTick(updateNodes)
      session.onEnd(() => {
        const active = forceDragRef.current
        if (!active || active.session !== session) return
        session.stop()
        forceDragRef.current = null
      })
      forceDragRef.current = { nodeId, session, dragging: true }
      session.beginInteraction()
    },
    [layoutMode, size.width, size.height, groupLinks, metrics],
  )

  useLayoutEffect(() => {
    const element = containerRef.current
    if (!element) return

    const measure = () => {
      const rect = element.getBoundingClientRect()
      const width = Math.round(rect.width)
      const height = Math.round(rect.height)
      const last = lastSizeRef.current
      if (last.width === width && last.height === height) return

      lastSizeRef.current = { width, height }
      stopForceDrag()
      setSize({ width, height })

      if (width > 0 && height > 0) {
        const { mode, links } = layoutConfigRef.current
        setNodes((current) => buildNodes(width, height, mode, links, current))
        flowRef.current?.setViewport({ x: 0, y: 0, zoom: 1 })
      }
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      observer.disconnect()
      stopForceDrag()
    }
  }, [stopForceDrag])

  const onNodesChange: OnNodesChange<CharacterFlowNode> = useCallback((changes) => {
    setNodes((current) => changes.applyTo(current))
  }, [])

  const handleNodeDragStart: OnNodeDrag<CharacterFlowNode> = useCallback(
    (_, node) => {
      stopForceDrag()
      startForceDrag(node.id, node.position)
    },
    [startForceDrag, stopForceDrag],
  )

  const handleNodeDrag: OnNodeDrag<CharacterFlowNode> = useCallback((_, node) => {
    const active = forceDragRef.current
    if (!active || active.nodeId !== node.id) return

    const index = characterIndexBySlug.get(node.id)
    if (index === undefined) return
    active.session.pin(index, node.position)
  }, [])

  const handleNodeDragStop: OnNodeDrag<CharacterFlowNode> = useCallback((_, node) => {
    const active = forceDragRef.current
    if (!active || active.nodeId !== node.id) return

    const index = characterIndexBySlug.get(node.id)
    if (index !== undefined) active.session.pin(index, node.position)
    active.dragging = false
    active.session.endInteraction()
  }, [])

  const handleResetLayout = useCallback(() => {
    if (size.width === 0 || size.height === 0) return
    stopForceDrag()
    setNodes((current) =>
      buildNodes(size.width, size.height, layoutMode, groupLinks, current),
    )
    setPinnedEdgeId(null)
    flowRef.current?.setViewport({ x: 0, y: 0, zoom: 1 })
  }, [size.width, size.height, layoutMode, groupLinks, stopForceDrag])

  const handleEdgeHover = useCallback((edgeId: string | null) => {
    setHoveredEdgeId(edgeId)
  }, [])

  const handleEdgePin = useCallback((edgeId: string) => {
    setPinnedEdgeId((current) => (current === edgeId ? null : edgeId))
    setNodes((current) =>
      current.some((node) => node.selected)
        ? current.map((node) => (node.selected ? { ...node, selected: false } : node))
        : current,
    )
  }, [])

  const handleNodeClick = useCallback(() => {
    setPinnedEdgeId(null)
  }, [])

  const handleNodeMouseEnter = useCallback((_: ReactMouseEvent, node: CharacterFlowNode) => {
    setHoveredNodeId(node.id)
  }, [])

  const handleNodeMouseLeave = useCallback((_: ReactMouseEvent, node: CharacterFlowNode) => {
    setHoveredNodeId((current) => (current === node.id ? null : current))
  }, [])

  const handlePaneClick = useCallback(() => {
    setPinnedEdgeId(null)
    setHoveredEdgeId(null)
    setHoveredNodeId(null)
  }, [])

  const handleGroupChange = useCallback(
    (groupId: string) => {
      const nextGroupId = activeGroupId === groupId ? null : groupId
      const nextGroup = nextGroupId
        ? (relationshipGroups.find((group) => group.id === nextGroupId) ?? null)
        : null
      const nextMode: LayoutMode = nextGroup ? 'relationships' : 'grid'
      const nextLinks = getGroupLinks(nextGroup)

      stopForceDrag()
      setActiveGroupId(nextGroupId)
      setPinnedEdgeId(null)
      setHoveredEdgeId(null)
      setHoveredNodeId(null)

      if (size.width > 0 && size.height > 0) {
        setNodes((current) =>
          buildNodes(size.width, size.height, nextMode, nextLinks, current),
        )
        flowRef.current?.setViewport({ x: 0, y: 0, zoom: 1 })
      }
    },
    [activeGroupId, size.width, size.height, stopForceDrag],
  )

  const selectedNodeId = useMemo(
    () => nodes.find((node) => node.selected)?.id ?? null,
    [nodes],
  )
  const focusNodeId = activeGroup ? (selectedNodeId ?? hoveredNodeId) : null
  const candidateFocusEdgeId = hoveredEdgeId ?? pinnedEdgeId
  const focusEdgeId =
    candidateFocusEdgeId && visibleRelationshipById.has(candidateFocusEdgeId)
      ? candidateFocusEdgeId
      : null

  const { activeNodeIds, activeEdgeIds } = useMemo(() => {
    const activeNodes = new Set<string>()
    const activeEdges = new Set<string>()

    if (focusNodeId) {
      activeNodes.add(focusNodeId)
      for (const relationship of relationships) {
        if (relationship.source === focusNodeId || relationship.target === focusNodeId) {
          activeEdges.add(relationship.id)
          activeNodes.add(relationship.source)
          activeNodes.add(relationship.target)
        }
      }
    }

    if (focusEdgeId) {
      activeEdges.add(focusEdgeId)
      const relationship = visibleRelationshipById.get(focusEdgeId)
      if (relationship) {
        activeNodes.add(relationship.source)
        activeNodes.add(relationship.target)
      }
    }

    return { activeNodeIds: activeNodes, activeEdgeIds: activeEdges }
  }, [focusNodeId, focusEdgeId, relationships, visibleRelationshipById])

  const participatingNodeIds = useMemo(() => {
    const ids = new Set<string>()
    for (const relationship of relationships) {
      ids.add(relationship.source)
      ids.add(relationship.target)
    }
    return ids
  }, [relationships])

  const focusContext = useMemo<GraphFocusContextValue>(
    () => ({
      avatarSize: metrics.avatar,
      focusNodeId,
      focusEdgeId,
      activeNodeIds,
      activeEdgeIds,
      hasFocus: activeNodeIds.size > 0,
      hasLayer: activeGroup !== null,
      participatingNodeIds,
      onEdgeHover: handleEdgeHover,
      onEdgePin: handleEdgePin,
    }),
    [
      metrics.avatar,
      focusNodeId,
      focusEdgeId,
      activeNodeIds,
      activeEdgeIds,
      activeGroup,
      participatingNodeIds,
      handleEdgeHover,
      handleEdgePin,
    ],
  )

  const focusedCharacter = focusNodeId ? characterBySlug.get(focusNodeId) : null
  const focusedTieCount =
    focusNodeId && activeGroup
      ? relationships.filter(
          (relationship) =>
            relationship.source === focusNodeId || relationship.target === focusNodeId,
        ).length
      : 0

  const graphStyle: GraphStyle = {
    '--char-avatar': `${metrics.avatar}px`,
    '--char-node-width': `${metrics.nodeWidth}px`,
    '--char-node-height': `${metrics.nodeHeight}px`,
    '--char-label-height': `${metrics.labelHeight}px`,
    '--char-gap': `${metrics.gap}px`,
    '--char-name-size': `${metrics.nameSize}px`,
  }

  return (
    <div className="character-graph-shell">
      <div className="character-graph__toolbar">
        <div className="character-graph__toolbar-main">
          <span className="character-graph__kicker">Relationship layer</span>
          <div className="character-graph__groups" role="group" aria-label="Relationship layers">
            {relationshipGroups.map((group) => {
              const isActive = group.id === activeGroup?.id
              return (
                <button
                  key={group.id}
                  type="button"
                  className="character-graph__group"
                  aria-pressed={isActive}
                  aria-label={`${isActive ? 'Hide' : 'Show'} ${group.label} relationships (${group.relationships.length})`}
                  title={`${isActive ? 'Hide' : 'Show'} ${group.label} relationships`}
                  onClick={() => handleGroupChange(group.id)}
                >
                  {group.label}
                  <span className="character-graph__group-count">{group.relationships.length}</span>
                </button>
              )
            })}
          </div>
          <button type="button" className="character-graph__reset" onClick={handleResetLayout}>
            <RotateCcw aria-hidden="true" size={14} strokeWidth={2} />
            Reset layout
          </button>
        </div>

        <p className="character-graph__description">
          {activeGroup
            ? activeGroup.description
            : 'The board starts as an even grid with no ties shown. Pick a relationship layer to reveal direct connections and rearrange the nodes around them.'}
        </p>

        {activeGroup ? (
          <div className="character-graph__toolbar-meta">
            <p className="character-graph__status" aria-live="polite">
              {focusedCharacter ? (
                <>
                  <strong>{focusedCharacter.name}</strong> — {focusedCharacter.role} ·{' '}
                  {focusedTieCount} {focusedTieCount === 1 ? 'tie' : 'ties'}
                </>
              ) : (
                'Hover or tap a connection for its label. Select a person to isolate their ties.'
              )}
            </p>
          </div>
        ) : null}
      </div>

      <GraphFocusContext.Provider value={focusContext}>
        <div
          ref={containerRef}
          className="character-graph relative h-[min(150svh,1180px)] min-h-[760px] overflow-hidden border-y border-white/10 bg-pitt-surface sm:h-[min(118svh,1060px)] sm:border-x lg:h-[clamp(620px,78svh,820px)] lg:min-h-0"
          style={graphStyle}
          role="region"
          aria-label={`${activeGroup ? activeGroup.label : 'Character'} relationship graph`}
        >
          {size.width > 0 && size.height > 0 ? (
            <ReactFlow<CharacterFlowNode, RelationshipFlowEdge>
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={onNodesChange}
              onInit={(instance) => {
                flowRef.current = instance
              }}
              onNodeDragStart={handleNodeDragStart}
              onNodeDrag={handleNodeDrag}
              onNodeDragStop={handleNodeDragStop}
              onNodeClick={handleNodeClick}
              onNodeMouseEnter={handleNodeMouseEnter}
              onNodeMouseLeave={handleNodeMouseLeave}
              onPaneClick={handlePaneClick}
              minZoom={0.5}
              maxZoom={2}
              nodesConnectable={false}
              zoomOnScroll={false}
              zoomOnDoubleClick={false}
              panOnScroll={false}
              selectionOnDrag={false}
              proOptions={{ hideAttribution: false }}
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={28}
                size={1.5}
                color="rgba(255, 255, 255, 0.14)"
              />
              <Controls
                position="bottom-left"
                orientation="horizontal"
                showInteractive={false}
                fitViewOptions={{ padding: 0.08, minZoom: 0.5, maxZoom: 1.5 }}
              />
            </ReactFlow>
          ) : null}
        </div>
      </GraphFocusContext.Provider>
    </div>
  )
}
