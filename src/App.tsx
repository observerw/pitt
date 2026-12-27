import { useState } from 'react'
import {
  addEdge,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Button } from '@/components/ui/button'

const initialNodes: Node[] = [
  { id: '1', position: { x: 80, y: 120 }, data: { label: 'Start' } },
  { id: '2', position: { x: 380, y: 120 }, data: { label: 'Process' } },
  { id: '3', position: { x: 680, y: 120 }, data: { label: 'End' } },
]

const initialEdges: Edge[] = [
  { id: 'e1-2', source: '1', target: '2' },
  { id: 'e2-3', source: '2', target: '3' },
]

export default function App() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [nextId, setNextId] = useState(4)

  const onConnect = (connection: Connection) => {
    setEdges((eds) => addEdge(connection, eds))
  }

  const addNode = () => {
    setNodes((nds) => [
      ...nds,
      {
        id: String(nextId),
        position: {
          x: 80 + ((nextId * 120) % 600),
          y: 260 + ((nextId * 60) % 160),
        },
        data: { label: `Node ${nextId}` },
      },
    ])
    setNextId((id) => id + 1)
  }

  return (
    <div className="flex h-screen w-screen flex-col">
      <header className="flex items-center justify-between border-b px-4 py-2">
        <h1 className="text-sm font-medium">pitt</h1>
        <Button size="sm" onClick={addNode}>
          Add node
        </Button>
      </header>
      <main className="min-h-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </main>
    </div>
  )
}
