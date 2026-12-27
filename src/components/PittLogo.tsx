interface PittLogoProps {
  className?: string
  title?: string
}

/**
 * Official The Pitt title lockup, recoloured through currentColor so it can sit
 * on yellow (black) or black/yellow (Pitt Yellow) grounds.
 */
export function PittLogo({ className, title }: PittLogoProps) {
  const isDecorative = !title

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 526.96545 183.05664"
      className={className}
      fill="currentColor"
      role={isDecorative ? undefined : 'img'}
      aria-hidden={isDecorative ? true : undefined}
      aria-label={title}
      focusable="false"
    >
      <g transform="translate(-0.00390575,-6.0058589)">
        <g>
          <path d="m 203.85742,6.078125 v 5.974609 h 10.09375 v 22.146485 h 6.18164 V 12.052734 h 9.88867 V 6.078125 Z" />
          <path d="m 251.13867,6.078125 v 27.8125 h 5.8711 V 21.941406 h 14.11328 v 11.949219 h 6.79883 V 6.1796875 h -6.79883 V 17.099609 H 257.00977 V 6.078125 Z" />
          <path d="m 299.98828,6.0058594 v 4.9824216 h 0.002 V 34 h 7.00196 v -0.0059 h 17.07812 v -4.980469 h -17.07812 v -7.001953 h 15.01172 V 18.003865 H 306.99224 V 10.98824 h 16.87109 V 6.0058594 Z" />
        </g>
        <g transform="translate(-0.0625)">
          <path d="m 98.185547,56 a 27.229521,26.186714 0 0 0 -0.884766,0.0625 V 56.01367 H 32.96875 v -0.0059 H 0.00390625 V 189.0625 H 32.96875 v -41.09375 h 64.242188 v -0.0508 a 27.230631,25.148993 0 0 0 1.044921,0.0684 A 27.230631,25.148993 0 0 0 125.4668,122.875 h 0.002 V 82.0625 h -0.006 A 27.229521,26.186714 0 0 0 98.185547,56 Z M 32.96875,82.503906 h 52.0625 v 0.02344 a 11.651522,9.5901356 0 0 1 7.78125,7.082031 v 26.074213 a 11.651522,9.5901356 0 0 1 -7.875,6.99805 v 0.0117 H 32.96875 Z" transform="translate(0.0625)" />
          <rect width="33.029564" height="133.04292" x="165.96875" y="55.96875" />
          <path d="m 286.96875,55.96875 v 0.158203 h -47.25977 v 28.880859 h 47.25977 V 189.01172 h 33.0293 V 85.007812 h 46.00781 V 56.126953 H 319.99805 V 55.96875 Z" />
          <path d="m 447.99477,55.96875 v 0.158203 H 400.735 v 28.880859 h 47.25977 V 189.01172 h 33.0293 V 85.007812 h 46.00781 V 56.126953 H 481.02407 V 55.96875 Z" />
        </g>
      </g>
    </svg>
  )
}
