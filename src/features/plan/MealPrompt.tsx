import { Utensils, X } from 'lucide-react'
import type { Meal } from '../../lib/types'

type Props = { meal: Meal; dayTitle: string; onFind: () => void; onSkip: () => void }

export function MealPrompt({ meal, dayTitle, onFind, onSkip }: Props) {
  return (
    <div className="meal-prompt">
      <span className="meal-icon"><Utensils size={14} strokeWidth={2.25} aria-hidden="true" /></span>
      <button type="button" className="meal-find" aria-label={`Find a place for ${meal} on ${dayTitle}`} onClick={onFind}>
        Find a place for {meal}
      </button>
      <button type="button" className="meal-skip" aria-label={`Not needed: ${meal} on ${dayTitle}`} title="Not needed" onClick={onSkip}><X size={16} aria-hidden /></button>
    </div>
  )
}
