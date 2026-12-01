// Dark minimal portaled tooltip for Product Matcher form fields (matches NextActionTooltip in WarrantyClaimsScreen.jsx)
// Supports hover, keyboard focus, click/tap pinning, Escape, and outside-click dismiss.
import { useState, useRef, useEffect, useId, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { HelpCircle } from 'lucide-react'

export default function FieldTooltip({
  label,
  description = '',
  items = [],
  align = 'left', // 'left' | 'right'
  variant = 'matcher', // 'matcher' | 'modal'
}) {
  const [isPinned, setIsPinned] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [coords, setCoords] = useState({ top: 0, left: 0 })
  const containerRef = useRef(null)
  const buttonRef = useRef(null)
  const tooltipId = useId()

  const isOpen = isPinned || isHovered

  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return
    const rect = buttonRef.current.getBoundingClientRect()
    const tooltipWidth = 256
    const padding = 12
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200
    const rawLeft = align === 'right' ? rect.right - tooltipWidth : rect.left
    const clampedLeft = Math.max(
      padding,
      Math.min(rawLeft, viewportWidth - tooltipWidth - padding)
    )
    setCoords({
      top: rect.bottom + 6,
      left: clampedLeft,
    })
  }, [align])

  useEffect(() => {
    if (!isOpen) return

    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsPinned(false)
        setIsHovered(false)
      }
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsPinned(false)
        setIsHovered(false)
      }
    }

    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, updatePosition])

  const handleOpenHover = () => {
    updatePosition()
    setIsHovered(true)
  }

  const handleToggle = (event) => {
    event.preventDefault()
    event.stopPropagation()
    if (isPinned) {
      setIsPinned(false)
      setIsHovered(false)
    } else {
      updatePosition()
      setIsPinned(true)
    }
  }

  const isModal = variant === 'modal'

  return (
    <span
      ref={containerRef}
      className="relative inline-flex items-center"
      onMouseEnter={handleOpenHover}
      onMouseLeave={() => setIsHovered(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        onFocus={handleOpenHover}
        onBlur={(event) => {
          if (!containerRef.current?.contains(event.relatedTarget)) {
            setIsPinned(false)
            setIsHovered(false)
          }
        }}
        aria-label={`About ${label}`}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        className={`p-0.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-neutral-400/50 transition-colors cursor-pointer ${
          isModal
            ? 'text-jds-on-surface-variant/70 hover:text-jds-on-surface'
            : 'text-neutral-400 hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
            className="fixed z-[9999] w-64 px-3 py-2 rounded-lg bg-neutral-800 dark:bg-neutral-900 text-neutral-100 border border-neutral-700/80 shadow-lg text-left pointer-events-none"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 mb-0.5">
              {label}
            </p>
            {description && (
              <p className="text-xs text-neutral-100 leading-relaxed">
                {description}
              </p>
            )}
            {items.length > 0 && (
              <ul className="mt-1.5 space-y-1 border-t border-neutral-700/70 pt-1.5">
                {items.map((item) => (
                  <li key={item.label} className="text-[11px] leading-snug text-neutral-300">
                    <span className="font-semibold text-neutral-100">{item.label}:</span>{' '}
                    {item.detail}
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body
        )}
    </span>
  )
}
