type Atlas = ReturnType<typeof import('./site-data').siteData>

declare module 'virtual:pitt/portraits' {
  const portraits: Atlas['portraits']
  export default portraits
}
declare module 'virtual:pitt/groups' {
  const groups: Atlas['groups']
  export default groups
}
declare module 'virtual:pitt/seasons' {
  const seasons: Atlas['seasons']
  export default seasons
}
declare module 'virtual:pitt/timelines' {
  const timelines: Atlas['timelines']
  export default timelines
}
declare module 'virtual:pitt/relationships' {
  const relationships: Atlas['relationships']
  export default relationships
}
