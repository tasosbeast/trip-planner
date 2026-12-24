import { Utensils } from 'lucide-react'
import type { Meal } from '../../lib/types'

type Props = { meal: Meal; dayTitle: string; onFind: () => void; onSkip: () => void }

export function MealPrompt({ meal, dayTitle, onFind, onSkip }: Props) {
  return (
    <div className="meal-prompt">
      <span className="meal-icon"><Utensils size={14} strokeWidth={2.25} aria-hidden="true" /></span>
      <span className="meal-text">No place for {meal} yet</span>
      <span className="meal-actions">
        <button type="button" className="link" aria-label={`Find a place for ${meal} on ${dayTitle}`} onClick={onFind}>Find a place</button>
        <button type="button" className="link" aria-label={`Not needed: ${meal} on ${dayTitle}`} onClick={onSkip}>Not needed</button>
      </span>
    </div>
  )
}
