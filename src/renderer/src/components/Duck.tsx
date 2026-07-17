import {
  ART_HEIGHT,
  ART_WIDTH,
  EYES,
  PARTS,
  SCALE,
  mirrorX,
  type Point,
  type Rect
} from '@shared/duck-art'
import { useCompanionStore } from '../store/companion'
import { useGaze } from '../hooks/useGaze'
import './Duck.css'

/** Art pixels to screen pixels. Always whole numbers — see shared/duck-art.ts. */
const s = (n: number): string => `${n * SCALE}px`

const ORIGIN: Point = { x: 0, y: 0 }

interface LayerProps {
  rect: Rect
  src: string
  offset?: Point
  mirrored?: boolean
  className?: string
}

function Layer({ rect, src, offset = ORIGIN, mirrored, className }: LayerProps): React.JSX.Element {
  return (
    <div
      className={className ? `layer ${className}` : 'layer'}
      style={{
        left: s(rect.x + offset.x),
        top: s(rect.y + offset.y),
        width: s(rect.w),
        height: s(rect.h),
        backgroundImage: `url(${src})`,
        // An exact horizontal flip: safe on pixel art, unlike rotation.
        transform: mirrored ? 'scaleX(-1)' : undefined
      }}
    />
  )
}

/**
 * Where each pupil sits, in whole art pixels.
 *
 * Rounding is the point: a pupil at a fractional offset would be resampled and
 * turn to mush. Snapping makes the eyes flick between positions, which is how
 * pixel art eyes are supposed to move.
 */
function pupilOffsets(state: string, gaze: Point): { left: Point; right: Point } {
  if (state === 'confused') {
    // Cross-eyed. Deleting that much has earned it.
    return { left: { x: 1, y: 0 }, right: { x: -1, y: 0 } }
  }
  const offset = {
    x: Math.round(gaze.x * EYES.maxOffset),
    y: Math.round(gaze.y * EYES.maxOffset)
  }
  return { left: offset, right: offset }
}

type Side = 'left' | 'right'

/**
 * Which wing taps next, from the machine's keystroke counter.
 *
 * The pose is driven by keystrokes, not a looping timer. A strip cycling at a
 * fixed fps regardless of what was typed is exactly what looked disconnected
 * from the keyboard.
 *
 * Releasing the wing is left to a CSS animation restarted by `key={wingFlip}`,
 * rather than a timer writing to state: batches land every 50ms during fast
 * typing, and a re-render per tap for something purely visual is waste.
 */
function tapSide(wingFlip: number): Side | null {
  if (wingFlip === 0) return null // nothing typed yet — do not tap on launch
  return wingFlip % 2 === 1 ? 'left' : 'right'
}

interface WingProps {
  side: Side
  tapping: boolean
  /** Restarts the tap animation on every keystroke. */
  flip: number
}

/**
 * One wing, resting or mid-tap.
 *
 * The raised and pressed poses are different shapes at different rects, so the
 * pressed one cannot simply cover the raised one — showing both is what made the
 * duck look like it had a spare wing, and like the wing never came back up.
 * Instead the two swap: the raised wing hides for exactly as long as the pressed
 * one shows, both driven by the same CSS timeline.
 *
 * The art files are the duck's RIGHT wing; the left is mirrored. See PARTS.
 */
function Wing({ side, tapping, flip }: WingProps): React.JSX.Element {
  const mirrored = side === 'left'
  const rect = (r: Rect): Rect => (mirrored ? mirrorX(r) : r)

  return (
    <>
      <Layer
        key={`up-${flip}-${tapping}`}
        rect={rect(PARTS.wingUp)}
        src="./duck/wing-up.png"
        mirrored={mirrored}
        className={tapping ? 'wing-lift' : undefined}
      />
      {tapping && (
        <Layer
          key={`down-${flip}`}
          rect={rect(PARTS.wingDown)}
          src="./duck/wing-down.png"
          mirrored={mirrored}
          className="wing-press"
        />
      )}
    </>
  )
}

export function Duck(): React.JSX.Element {
  const state = useCompanionStore((st) => st.machine.state)
  const wingFlip = useCompanionStore((st) => st.machine.wingFlip)
  const gaze = useGaze()

  const asleep = state === 'sleep'
  const pupils = pupilOffsets(state, gaze)
  const tap = tapSide(wingFlip)

  const pupilRect = (eye: Point): Rect => ({
    x: eye.x - EYES.pupilSize / 2,
    y: eye.y - EYES.pupilSize / 2,
    w: EYES.pupilSize,
    h: EYES.pupilSize
  })

  return (
    <div
      className="duck"
      style={
        {
          width: s(ART_WIDTH),
          height: s(ART_HEIGHT),
          // One art pixel, so the effect keyframes can move in whole ones.
          '--px': `${SCALE}px`
        } as React.CSSProperties
      }
    >
      <Layer rect={PARTS.body} src="./duck/body.png" />

      {/* Pupils sit straight on the head — there are no eye whites. Hidden while
          asleep so they cannot show through the closed lids.

          Awake, the pupils and the lid share one blink timeline with opposite
          opacity, so the lid only ever appears while the pupils are gone. It is
          pure CSS: a blink is not worth a timer, a re-render, or any state. */}
      {!asleep && (
        <>
          <Layer
            rect={pupilRect(EYES.left)}
            src="./duck/pupil.png"
            offset={pupils.left}
            className="blink-eye"
          />
          <Layer
            rect={pupilRect(EYES.right)}
            src="./duck/pupil.png"
            offset={pupils.right}
            className="blink-eye"
          />
          <Layer rect={PARTS.eyelid} src="./duck/eyelid.png" className="blink-lid" />
        </>
      )}
      {asleep && <Layer rect={PARTS.eyelid} src="./duck/eyelid.png" />}

      {/* Keyboard in front of the body, wings in front of the keyboard. */}
      <Layer rect={PARTS.keyboard} src="./duck/keyboard.png" />

      <Wing side="left" tapping={tap === 'left'} flip={wingFlip} />
      <Wing side="right" tapping={tap === 'right'} flip={wingFlip} />

      {state === 'flow' && (
        <>
          <Layer rect={PARTS.fxSpark} src="./duck/fx-spark.png" className="fx-spark" />
          <Layer rect={mirrorX(PARTS.fxSpark)} src="./duck/fx-spark.png" className="fx-spark" />
        </>
      )}
      {state === 'confused' && (
        <Layer rect={PARTS.fxQuestion} src="./duck/fx-question.png" className="fx-question" />
      )}
      {asleep && <Layer rect={PARTS.fxZzz} src="./duck/fx-zzz.png" className="fx-zzz" />}
    </div>
  )
}
