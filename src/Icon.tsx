import type { Tool } from './catalog'

// Layered glyphs for the most-used file types use the same accent as the card.
function Glyph({ tool }: { tool: Tool }) {
  const current = 'currentColor'
  switch (tool.id) {
    case 'image-compress':
      return (
        <>
          <rect x="2" y="3" rx="5" width="28" height="26" fill={current} opacity=".25" />
          <circle cx="11" cy="11" r="3.5" fill={current} />
          <path
            d="M2 22l5-4.7q1.7-1.5 3.5 0L17 24l-3.5-4 6.7-7q1.7-1.8 3.6 0l6.2 6v5a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5Z"
            fill={current}
          />
        </>
      )
    case 'pdf-merge':
    case 'pdf-rotate':
    case 'pdf-split':
      return (
        <>
          <path d="M5 5q0-3 3-3h11l8 8v17q0 3-3 3H8q-3 0-3-3Z" fill={current} />
          <path d="M19 2v5q0 3 3 3h5Z" fill="#fff" opacity=".58" />
          <rect x="1" y="14" rx="2" width="26" height="11.5" fill={current} />
          <text
            x="14.1"
            y="22.8"
            fill="white"
            textAnchor="middle"
            fontFamily="Arial,sans-serif"
            fontSize="9.4"
            fontWeight="bold"
            letterSpacing=".1"
          >
            PDF
          </text>
        </>
      )
    case 'markdown':
      return (
        <>
          <rect x=".5" y="5" width="31" height="22" rx="4" fill={current} />
          <path
            d="M6 21V11l5 6 5-6v10"
            stroke="#fff"
            strokeWidth="2.6"
            strokeLinejoin="round"
            fill="none"
          />
          <path d="M22 10h3v6.5h3.2L23.5 22l-4.7-5.5H22Z" fill="white" />
        </>
      )
    case 'timestamp':
      return (
        <>
          <circle cx="16" cy="16" r="14" fill={current} />
          <path
            d="M16 7.5V16l5.5 3.5"
            stroke="white"
            strokeLinecap="round"
            strokeWidth="2.7"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      )
    case 'color':
      return (
        <>
          <path
            d="M30 14.7C30 7.6 24 2 16.2 2A14.3 14.3 0 0 0 2 16.1c0 8.1 6.3 14 13.6 14 4.7 0 5.4-3.1 4-5.5-1.7-3.2.2-5.1 3.6-5.1 4.5 0 6.8-1 6.8-4.8Z"
            fill={current}
          />
          {[
            [8.1, 18.5],
            [10, 11],
            [16.6, 7.9],
            [23.3, 11.2],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="2.3" fill="white" />
          ))}
        </>
      )
    case 'password':
      return (
        <>
          <path
            d="M15 1.7a2.5 2.5 0 0 1 2 0l10 4.2q1.4.6 1.4 2.5v6.1c0 8.5-6.2 12.9-11.2 15.5a2.7 2.7 0 0 1-2.4 0c-5-2.6-11.2-7-11.2-15.5V8.4q0-1.9 1.4-2.5Z"
            fill={current}
          />
          <circle cx="16" cy="13.8" r="3.4" fill="white" />
          <path d="M14.6 15H17.4L18.3 21H13.7Z" fill="white" />
        </>
      )
    case 'base64':
      return (
        <text
          x="16"
          y="23.5"
          fontSize="21"
          fontWeight="800"
          fontFamily="Arial,sans-serif"
          fill={current}
          textAnchor="middle"
          letterSpacing="-.9"
        >
          64
        </text>
      )
    case 'text-diff':
      return (
        <>
          <rect x="2" y="3" width="12.7" height="26" rx="3.5" fill={current} />
          <rect x="17.3" y="3" width="12.7" height="26" rx="3.5" fill={current} opacity=".62" />
          <path
            d="M6 11h5M6 16h5M6 21h3M21 11h5M21 16h3M21 21h5"
            strokeWidth="1.9"
            strokeLinecap="round"
            stroke="white"
          />
        </>
      )
    default:
      return null
  }
}
export function ToolIcon({ tool }: { tool: Tool }) {
  const glyph = Glyph({ tool })
  return (
    <span className={'tool-icon ' + tool.color} aria-hidden="true">
      {glyph ? (
        <svg viewBox="0 0 32 32" width="27" height="27">
          {glyph}
        </svg>
      ) : (
        <tool.icon size={26} strokeWidth={tool.id === 'json' ? 2.9 : 2.35} />
      )}
    </span>
  )
}
