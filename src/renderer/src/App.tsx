import { Duck } from './components/Duck'
import { useCompanionFeed } from './hooks/useCompanionFeed'

export function App(): React.JSX.Element {
  useCompanionFeed()

  return (
    <div className="stage">
      <Duck />
    </div>
  )
}
