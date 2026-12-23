import { PlanScreen } from './features/plan/PlanScreen'
import { sampleTrip } from './features/plan/sampleTrip'

export function App() {
  return <PlanScreen trip={sampleTrip} />
}
