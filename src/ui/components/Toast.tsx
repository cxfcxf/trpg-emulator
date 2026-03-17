import { useEffect, useState } from 'react'

interface ToastProps {
  message: string | null
  duration?: number
}

export function Toast({ message, duration = 3000 }: ToastProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (message) {
      setVisible(true)
      const timer = setTimeout(() => setVisible(false), duration)
      return () => clearTimeout(timer)
    }
  }, [message, duration])

  if (!visible || !message) return null

  return <div className="toast">{message}</div>
}
