import relationshipGroups from 'virtual:pitt/groups'

// Group IDs, endpoints and uniqueness are checked by SQLite before rendering.
export { relationshipGroups }
export type RelationshipGroup = (typeof relationshipGroups)[number]
export type Relationship = RelationshipGroup['relationships'][number]
