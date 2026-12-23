import IntroBoard from './IntroBoard'

export const SIGNED_OUT_LINE = 'Training uses positions from your own games.'

export default function SignedOutTraining({ size = 400 }: { size?: number }) {
  return (
    <div className="training-grid">
      <IntroBoard size={size} />
      <div className="training-panel">
        <h1 className="training-title">{SIGNED_OUT_LINE}</h1>
        <p className="training-hint">Analyze a batch first, then sign up to keep it and train it here.</p>
        <div className="training-actions">
          <a className="training-btn training-btn-primary" href="/">Analyze my games</a>
          <a className="training-btn training-btn-quiet" href="/signup">Sign up</a>
          <a className="training-btn training-btn-quiet" href="/login">Sign in</a>
        </div>
      </div>
    </div>
  )
}
