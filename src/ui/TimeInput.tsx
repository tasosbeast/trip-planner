import { useState, type ComponentProps } from 'react'
import { isWholeClock, parseClock } from '../lib/clock'

type Props = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur' | 'type'> & {
  /** HH:MM, or nothing. */
  value: string
  onChange: (time: string) => void
  /** You left the field. */
  onDone?: (time: string) => void
}

/** A time of day. The browser's own field shows 04:00 PM where the device does, while everything else here says 16:00. */
export function TimeInput({ value, onChange, onDone, onKeyDown, ...rest }: Props) {
  const [text, setText] = useState(value)
  const [shown, setShown] = useState(value)
  // It was changed from outside.
  if (shown !== value) {
    setShown(value)
    setText(value)
  }

  function tell(time: string) {
    if (time === value) return
    setShown(time)
    onChange(time)
  }

  function finish() {
    const time = text.trim() ? parseClock(text) : ''
    setText(time ?? value)
    if (time !== null) tell(time)
    return time ?? value
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="--:--"
      maxLength={8}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={({ target }) => {
        setText(target.value)
        if (!target.value) tell('')
        else if (isWholeClock(target.value)) {
          const time = parseClock(target.value)
          if (time) tell(time)
        }
      }}
      onBlur={() => {
        const time = finish()
        onDone?.(time)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish()
        onKeyDown?.(e)
      }}
    />
  )
}
